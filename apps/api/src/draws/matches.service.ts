import { randomUUID } from 'node:crypto'
import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common'
import { validateScore } from '@padelja/fft-rules'
import type {
  forfeitSchema,
  matchOperationSchema,
  setMatchScoreSchema,
  startMatchSchema,
  walkoverSchema,
} from '@padelja/shared'
import {
  type MatchCallResult,
  matchCallSms,
  pickLocale,
  translate,
  translateLabel,
} from '@padelja/shared'
import type { z } from 'zod'
import { Prisma } from '../generated/prisma/client'
import { LiveGateway } from '../live/live.gateway'
import { PrismaService } from '../prisma/prisma.service'
import { eventLabel } from '../public/registration.mails'
import { PushService } from '../push/push.service'
import { SmsService } from '../sms/sms.service'
import { BracketsService } from './brackets.service'
import { formatOf } from './match-formats'
import { parseWalkover } from './pool-tables'

type Operation = z.infer<typeof matchOperationSchema>
type Found = Awaited<ReturnType<MatchesService['find']>>
const OPEN = ['PENDING', 'READY', 'CALLED', 'IN_PROGRESS'] as const

/** Résultat d'un match (poule ou tableau) : score, W.O., abandon, non disputé, annulation, forfait. */
/**
 * Heure d'un geste du JAP (PJA-89) : celle de l'appareil (`at`), recalée de l'écart entre son horloge et
 * celle du serveur mesuré à l'envoi (`x-sent-at`), bornée aux 12 dernières heures ; sinon l'heure du serveur.
 */
export function deviceTime(at?: string, sentAt?: string, now = Date.now()): Date {
  const t = at ? Date.parse(at) : Number.NaN
  if (Number.isNaN(t)) return new Date(now)
  const sent = sentAt ? Date.parse(sentAt) : Number.NaN
  const fixed = t + (Number.isNaN(sent) ? 0 : now - sent)
  return fixed > now || fixed < now - 12 * 3_600_000 ? new Date(now) : new Date(fixed)
}

@Injectable()
export class MatchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly brackets: BracketsService,
    private readonly live: LiveGateway,
    private readonly sms: SmsService,
    private readonly push: PushService,
  ) {}

  private async find(tournamentId: string, matchId: string) {
    const match = await this.prisma.match.findFirst({
      where: { id: matchId, stage: { event: { tournamentId } } },
      include: { stage: { include: { event: true } } },
    })
    if (!match) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Match introuvable' })
    return match
  }

  /**
   * Écrit le résultat en une transaction : contrôle de version, journal avant / après, puis
   * progression du tableau. Un rejeu de la même opération renvoie l'état actuel.
   */
  private async apply(
    tournamentId: string,
    matchId: string,
    userId: string | null,
    op: Operation,
    type: string | ((m: Found) => string),
    data: (m: Found) => Prisma.MatchUpdateManyMutationInput,
    needsTeams = true,
  ) {
    const match = await this.find(tournamentId, matchId)
    if (await this.prisma.matchEvent.findUnique({ where: { operationId: op.operationId } }))
      return this.dto(match)
    const conflict = () =>
      new ConflictException({
        code: 'VERSION_CONFLICT',
        message: 'Le match a été modifié entre-temps : recharge-le',
      })
    if (op.version !== match.version) throw conflict()
    if (needsTeams && (!match.teamAId || !match.teamBId))
      throw new ConflictException({
        code: 'NOT_READY',
        message: 'Les deux paires ne sont pas encore connues',
      })
    const update = data(match)
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.match.updateMany({
        where: { id: matchId, version: match.version },
        data: { ...update, version: { increment: 1 } },
      })
      if (!count) throw conflict()
      await tx.matchEvent.create({
        data: {
          operationId: op.operationId,
          matchId,
          userId,
          type: typeof type === 'string' ? type : type(match),
          payload: {
            before: {
              score: match.score,
              winnerId: match.winnerId,
              status: match.status,
              walkover: match.walkoverReason,
            },
            after: update,
          } as Prisma.InputJsonValue,
        },
      })
      if (match.stage.type === 'POOL') {
        await this.brackets.syncWithPools(tx, match.stage.eventId)
        return
      }
      const live = await tx.match.findMany({
        where: { stageId: match.stageId, status: 'IN_PROGRESS' },
      })
      await this.brackets.propagate(tx, match.stageId)
      // Une correction ne change pas les paires d'un match en cours sur une piste
      const after = await tx.match.findMany({ where: { id: { in: live.map((m) => m.id) } } })
      if (
        live.some((m) =>
          after.some((x) => x.id === m.id && (x.teamAId !== m.teamAId || x.teamBId !== m.teamBId)),
        )
      )
        throw new ConflictException({
          code: 'DOWNSTREAM_STARTED',
          message:
            'Un match suivant est en cours avec l’ancien vainqueur : annule d’abord son lancement',
        })
    })
    this.live.publish(
      tournamentId,
      update.status === 'IN_PROGRESS'
        ? 'match.started'
        : update.status === 'READY'
          ? 'schedule.changed'
          : 'match.finished',
      matchId,
    )
    return this.dto(await this.find(tournamentId, matchId))
  }

  setScore(
    tournamentId: string,
    matchId: string,
    userId: string | null,
    input: z.infer<typeof setMatchScoreSchema>,
    sentAt?: string,
  ) {
    return this.apply(
      tournamentId,
      matchId,
      userId,
      input,
      (m) => (m.status === 'FINISHED' ? 'SCORE_CORRECTED' : 'SCORE'),
      (m) => {
        const check = validateScore(formatOf(m, m.stage.event), input.score)
        if (!check.ok)
          throw new UnprocessableEntityException({ code: 'INVALID_SCORE', message: check.error })
        const correction = m.status === 'FINISHED'
        return {
          score: input.score as Prisma.InputJsonValue,
          winnerId: check.winner === 'a' ? m.teamAId : m.teamBId,
          status: 'FINISHED',
          walkoverReason: null,
          finishedAt: correction ? m.finishedAt : deviceTime(input.at, sentAt),
          // Saisie des joueurs (QR) réglée par ce score
          proposedScore: Prisma.DbNull,
          proposedBy: null,
          scoreDispute: false,
        }
      },
    )
  }

  /** Lance le match sur une piste : en cours, heure réelle de début. */
  async start(
    tournamentId: string,
    matchId: string,
    userId: string,
    input: z.infer<typeof startMatchSchema>,
    sentAt?: string,
  ) {
    const court = await this.prisma.court.findFirst({
      where: {
        id: input.courtId,
        OR: [
          { tournaments: { some: { id: tournamentId } } },
          { club: { tournaments: { some: { id: tournamentId } } } },
        ],
      },
    })
    if (!court) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Piste introuvable' })
    const busy = await this.prisma.match.findFirst({
      where: {
        courtId: input.courtId,
        status: 'IN_PROGRESS',
        stage: { event: { tournamentId } },
        NOT: { id: matchId },
      },
    })
    if (busy)
      throw new ConflictException({
        code: 'COURT_BUSY',
        message: 'Un match est déjà en cours sur cette piste',
      })
    if (input.underRest)
      await this.prisma.tournamentLog.create({
        data: {
          tournamentId,
          userId,
          action: 'match.started_under_rest',
          details: { matchId, reason: input.underRest },
        },
      })
    const started = await this.apply(
      tournamentId,
      matchId,
      userId,
      input,
      input.underRest ? 'STARTED_UNDER_REST' : 'STARTED',
      (m) => {
        if (!(['PENDING', 'READY', 'CALLED'] as string[]).includes(m.status))
          throw new ConflictException({
            code: 'ALREADY_STARTED',
            message: 'Match déjà lancé ou terminé',
          })
        return {
          status: 'IN_PROGRESS',
          courtId: input.courtId,
          startedAt: deviceTime(input.at, sentAt),
          ...(input.newBalls ? { ballBoxes: Math.max(1, m.ballBoxes) } : {}),
        }
      },
    )
    // Appel par SMS en tâche de fond : le lancement ne dépend pas du fournisseur
    void this.call(tournamentId, matchId, court.name)
    return started
  }

  /**
   * Appel du match : notification gratuite aux appareils qui suivent la paire, SMS si le tournoi
   * l'a activé (décompté des crédits). `only` : rappel limité aux paires données (absentes).
   */
  private async call(
    tournamentId: string,
    matchId: string,
    court: string,
    only?: string[],
    recall = false,
  ): Promise<MatchCallResult> {
    const t = await this.prisma.tournament.findUniqueOrThrow({ where: { id: tournamentId } })
    const m = await this.prisma.match.findUniqueOrThrow({
      where: { id: matchId },
      include: {
        stage: { include: { event: true } },
        teamA: { include: { members: { include: { player: true } } } },
        teamB: { include: { members: { include: { player: true } } } },
      },
    })
    const label = eventLabel(m.stage.event)
    const teams = [m.teamA, m.teamB].filter(
      (tm): tm is NonNullable<typeof tm> => !!tm && (!only || only.includes(tm.id)),
    )
    const result: MatchCallResult = { push: 0, sms: 0, smsIssue: null }
    if (t.pushMatchCalls)
      result.push = await this.push
        .notifyTeams(
          teams.map((tm) => tm.id),
          (locale) => ({
            title: translate(locale, recall ? 'push.call.recall' : 'push.call.title'),
            body: translate(locale, 'push.call.body', {
              event: translateLabel(locale, label),
              court: translateLabel(locale, court),
            }),
          }),
        )
        .catch(() => 0)
    if (!t.smsMatchCalls) return result
    // Un SMS par paire, au premier joueur qui a un numéro
    const phones = teams
      .map((tm) => ({
        teamId: tm.id,
        to: tm.members.find((x) => x.player.phone)?.player.phone ?? null,
      }))
      .filter((x): x is { teamId: string; to: string } => !!x.to)
    if (!phones.length) return { ...result, smsIssue: 'NO_PHONE' }
    const regs = await this.prisma.registration.findMany({
      where: { teamId: { in: phones.map((x) => x.teamId) }, eventId: m.stage.eventId },
      select: { teamId: true, locale: true },
    })
    const localeOf = (teamId: string) => pickLocale(regs.find((r) => r.teamId === teamId)?.locale)
    const sent = await this.sms
      .send(
        t.clubId,
        tournamentId,
        phones.map(({ teamId, to }) => ({
          to,
          text: matchCallSms({ tournament: t.name, label, court }, localeOf(teamId)),
        })),
      )
      .catch(() => ({ sent: 0, reason: null }))
    return {
      ...result,
      sms: sent.sent,
      smsIssue: sent.reason === 'NO_CREDITS' ? 'NO_CREDITS' : null,
    }
  }

  /** Rappel d'un match appelé ou lancé : même message, aux paires données (absentes) ou aux deux. */
  async recall(tournamentId: string, matchId: string, userId: string, teamIds?: string[]) {
    const m = await this.prisma.match.findFirst({
      where: { id: matchId, stage: { event: { tournamentId } } },
      include: { court: true },
    })
    if (!m) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Match introuvable' })
    if (!m.court || !(['CALLED', 'IN_PROGRESS'] as string[]).includes(m.status))
      throw new ConflictException({
        code: 'NOT_CALLED',
        message: 'Ce match n’est pas encore appelé sur une piste',
      })
    const result = await this.call(tournamentId, matchId, m.court.name, teamIds, true)
    const recalled = (teamIds?.length ? teamIds : [m.teamAId, m.teamBId]).filter(
      (x): x is string => !!x,
    )
    await this.prisma.match.update({
      where: { id: matchId },
      data: { recalledAt: new Date(), recalledTeamIds: recalled },
    })
    this.live.publish(tournamentId, 'match.recalled', matchId)
    await this.prisma.tournamentLog.create({
      data: {
        tournamentId,
        userId,
        action: 'match.recalled',
        details: { matchId, teamIds: teamIds ?? null, ...result },
      },
    })
    return result
  }

  /** W.O., abandon (score partiel conservé) ou disqualification, avec motif pour le rapport du JA. */
  walkover(
    tournamentId: string,
    matchId: string,
    userId: string,
    input: z.infer<typeof walkoverSchema>,
    sentAt?: string,
  ) {
    return this.apply(tournamentId, matchId, userId, input, input.kind, (m) => ({
      status: 'WALKOVER',
      winnerId: input.winner === 'a' ? m.teamAId : m.teamBId,
      score:
        input.kind === 'RETIREMENT' && input.partialScore
          ? (input.partialScore as Prisma.InputJsonValue)
          : Prisma.DbNull,
      walkoverReason: JSON.stringify({
        kind: input.kind,
        justified: input.justified,
        reason: input.reason,
      }),
      finishedAt: deviceTime(input.at, sentAt),
    }))
  }

  /** Match non disputé (météo, incident) : les deux paires prennent le rang le moins favorable. */
  notPlayed(tournamentId: string, matchId: string, userId: string, op: Operation) {
    return this.apply(tournamentId, matchId, userId, op, 'NOT_PLAYED', () => ({
      status: 'NOT_PLAYED',
      winnerId: null,
      score: Prisma.DbNull,
      walkoverReason: null,
    }))
  }

  /** Annule le résultat (score, W.O., non disputé) : le match redevient à jouer. */
  reset(tournamentId: string, matchId: string, userId: string, op: Operation) {
    return this.apply(
      tournamentId,
      matchId,
      userId,
      op,
      (m) =>
        m.status === 'WALKOVER' || parseWalkover(m.walkoverReason)?.auto
          ? 'WALKOVER_CANCELLED'
          : 'RESET',
      () => ({
        status: 'READY',
        winnerId: null,
        score: Prisma.DbNull,
        walkoverReason: null,
        finishedAt: null,
        // Annule aussi un lancement sur piste
        startedAt: null,
      }),
      false,
    )
  }

  /**
   * Forfait d'une paire pour la suite de l'épreuve : W.O. sur tous ses matchs de poule non joués,
   * puis en cascade dans le tableau dès qu'elle y est placée (chaque W.O. reste annulable).
   */
  async forfeit(
    tournamentId: string,
    eventId: string,
    userId: string,
    input: z.infer<typeof forfeitSchema>,
  ) {
    const reg = await this.prisma.registration.findFirst({
      where: { eventId, teamId: input.teamId, event: { tournamentId } },
    })
    if (!reg)
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Paire introuvable dans cette épreuve',
      })
    const count = () =>
      this.prisma.match.count({
        where: {
          stage: { eventId },
          status: 'WALKOVER',
          OR: [{ teamAId: input.teamId }, { teamBId: input.teamId }],
        },
      })
    const before = await count()
    await this.prisma.$transaction(async (tx) => {
      await tx.registration.update({
        where: { id: reg.id },
        data: {
          forfeitedAt: new Date(),
          forfeitJustified: input.justified,
          forfeitReason: input.reason ?? null,
        },
      })
      const reason = JSON.stringify({
        kind: 'WALKOVER',
        justified: input.justified,
        reason: input.reason,
        auto: true,
      })
      const poolMatches = await tx.match.findMany({
        where: {
          stage: { eventId, type: 'POOL' },
          status: { in: [...OPEN] },
          OR: [{ teamAId: input.teamId }, { teamBId: input.teamId }],
        },
      })
      const forfeited = new Set(
        (await tx.registration.findMany({ where: { eventId, forfeitedAt: { not: null } } })).map(
          (r) => r.teamId,
        ),
      )
      for (const m of poolMatches) {
        const other = m.teamAId === input.teamId ? m.teamBId : m.teamAId
        const both = !!other && forfeited.has(other)
        await tx.match.update({
          where: { id: m.id },
          data: {
            status: both ? 'NOT_PLAYED' : 'WALKOVER',
            winnerId: both ? null : other,
            walkoverReason: reason,
            version: { increment: 1 },
          },
        })
        await tx.matchEvent.create({
          data: {
            operationId: randomUUID(),
            matchId: m.id,
            userId,
            type: 'WALKOVER_AUTO',
            payload: { forfeit: input },
          },
        })
      }
      await this.brackets.syncWithPools(tx, eventId)
      for (const stage of await tx.stage.findMany({ where: { eventId, type: { not: 'POOL' } } }))
        await this.brackets.propagate(tx, stage.id)
      await tx.tournamentLog.create({
        data: { tournamentId, userId, action: 'team.forfeited', details: { eventId, ...input } },
      })
    })
    this.live.publish(tournamentId, 'match.finished')
    return { walkovers: (await count()) - before }
  }

  /** Correction des heures par le JAP (PJA-89), journalisée avant / après. */
  async setTimes(
    tournamentId: string,
    matchId: string,
    userId: string,
    input: { startedAt: string; finishedAt: string | null },
  ) {
    const m = await this.find(tournamentId, matchId)
    await this.prisma.$transaction([
      this.prisma.match.update({
        where: { id: m.id },
        data: {
          startedAt: new Date(input.startedAt),
          finishedAt: input.finishedAt ? new Date(input.finishedAt) : null,
          version: { increment: 1 },
        },
      }),
      this.prisma.matchEvent.create({
        data: {
          operationId: randomUUID(),
          matchId: m.id,
          userId,
          type: 'TIMES_CORRECTED',
          payload: {
            before: {
              startedAt: m.startedAt?.toISOString() ?? null,
              finishedAt: m.finishedAt?.toISOString() ?? null,
            },
            after: input,
          },
        },
      }),
    ])
    this.live.publish(tournamentId, 'schedule.changed', matchId)
    return this.dto(await this.find(tournamentId, matchId))
  }

  async events(tournamentId: string, matchId: string) {
    await this.find(tournamentId, matchId)
    const rows = await this.prisma.matchEvent.findMany({
      where: { matchId },
      include: { user: { select: { name: true, email: true } } },
      orderBy: { createdAt: 'desc' },
    })
    return rows.map((e) => ({
      id: e.id,
      type: e.type,
      payload: e.payload,
      userName: e.user ? e.user.name || e.user.email : null,
      createdAt: e.createdAt.toISOString(),
    }))
  }

  private dto(m: Found) {
    return {
      id: m.id,
      stageId: m.stageId,
      round: m.round,
      order: m.order,
      teamAId: m.teamAId,
      teamBId: m.teamBId,
      courtId: m.courtId,
      status: m.status,
      score: (m.score as { a: number; b: number }[] | null) ?? null,
      winnerId: m.winnerId,
      version: m.version,
    }
  }
}
