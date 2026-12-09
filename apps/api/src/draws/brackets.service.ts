import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import {
  type DrawFormat,
  type DrawTemplate,
  drawTemplate,
  generateDraw,
  roundLabel,
} from '@padelja/fft-rules'
import { canEditEvents } from '@padelja/shared'
import type { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'

type Tx = Prisma.TransactionClient
export type BracketLayout = {
  kind: 'bracket'
  format: DrawFormat
  size: number
  seed: string
  placement: (string | null)[]
}
type Value = { team: string } | { bye: true } | { pending: true }

/** Clé d'un match du gabarit en base : tour + rang dans le tour. */
export function templateKeys(t: DrawTemplate) {
  const perRound = new Map<number, number>()
  return new Map(
    t.matches.map((m) => {
      const order = perRound.get(m.round) ?? 0
      perRound.set(m.round, order + 1)
      return [m.id, { round: m.round, order, match: m }]
    }),
  )
}

/** Tableau final d'une épreuve : génération, vue, progression des vainqueurs et perdants. */
@Injectable()
export class BracketsService {
  constructor(private readonly prisma: PrismaService) {}

  async generate(tournamentId: string, eventId: string, userId: string, format: DrawFormat) {
    const event = await this.prisma.event.findFirst({
      where: { id: eventId, tournamentId },
      include: { tournament: true },
    })
    if (!event) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Épreuve introuvable' })
    if (!canEditEvents(event.tournament.status))
      throw new ConflictException({
        code: 'TOURNAMENT_LOCKED',
        message: 'Tableaux publiés : le tableau est figé',
      })
    if (!event.drawSeed)
      throw new ConflictException({
        code: 'NOT_SEEDED',
        message: 'Calcule d’abord l’ordre d’entrée de l’épreuve',
      })
    const regs = await this.prisma.registration.findMany({
      where: { eventId, status: { in: ['CONFIRMED', 'WILDCARD'] }, seed: { not: null } },
      orderBy: { seed: 'asc' },
    })
    const existing = await this.prisma.match.count({
      where: { stage: { eventId, type: 'BRACKET' }, status: { in: ['FINISHED', 'WALKOVER'] } },
    })
    if (existing)
      throw new ConflictException({
        code: 'DRAW_STARTED',
        message: 'Des matchs du tableau sont joués : régénération impossible',
      })
    let draw: ReturnType<typeof generateDraw>
    try {
      draw = generateDraw(
        format,
        regs.map((r) => r.teamId),
        event.drawSeed,
      )
    } catch (e) {
      throw new ConflictException({ code: 'TEAM_COUNT', message: (e as Error).message })
    }
    const layout: BracketLayout = {
      kind: 'bracket',
      format,
      size: draw.template.size,
      seed: event.drawSeed,
      placement: draw.placement,
    }
    const keys = templateKeys(draw.template)
    const last = await this.prisma.stage.aggregate({ where: { eventId }, _max: { position: true } })
    await this.prisma.$transaction(async (tx) => {
      await tx.stage.deleteMany({ where: { eventId, type: 'BRACKET' } })
      const stage = await tx.stage.create({
        data: {
          eventId,
          type: 'BRACKET',
          name: `Tableau ${format}`,
          position: (last._max.position ?? 0) + 1,
          layout: layout as unknown as Prisma.InputJsonValue,
          matches: { create: [...keys.values()].map(({ round, order }) => ({ round, order })) },
        },
      })
      await this.propagate(tx, stage.id)
      await tx.event.update({
        where: { id: eventId },
        data: { drawFormat: `${format}-${draw.template.size}` },
      })
      await tx.tournamentLog.create({
        data: {
          tournamentId,
          userId,
          action: 'draw.generated',
          details: { eventId, format, size: draw.template.size, seed: event.drawSeed },
        },
      })
    })
    return this.view(tournamentId, eventId)
  }

  /**
   * Recalcule les paires de chaque match depuis le placement et les résultats : vainqueur (ou
   * perdant en TMC) vers la bonne place, exempts franchis d'office. Refuse de changer un match joué.
   */
  async propagate(tx: Tx, stageId: string) {
    const stage = await tx.stage.findUniqueOrThrow({
      where: { id: stageId },
      include: { matches: true },
    })
    const layout = stage.layout as unknown as BracketLayout
    const template = drawTemplate(layout.format, layout.size)
    const byKey = new Map(stage.matches.map((m) => [`${m.round}:${m.order}`, m]))
    const results = new Map<string, { winner: Value; loser: Value }>()
    const resolve = (s: DrawTemplate['matches'][number]['a']): Value => {
      if ('slot' in s) {
        const team = layout.placement[s.slot]
        return team ? { team } : { bye: true }
      }
      const r = results.get('winnerOf' in s ? s.winnerOf : s.loserOf)
      if (!r) return { pending: true }
      return 'winnerOf' in s ? r.winner : r.loser
    }
    for (const [id, { round, order, match: tm }] of templateKeys(template)) {
      const row = byKey.get(`${round}:${order}`)
      if (!row) continue
      const a = resolve(tm.a)
      const b = resolve(tm.b)
      const teamAId = 'team' in a ? a.team : null
      const teamBId = 'team' in b ? b.team : null
      const played = row.status === 'FINISHED' || row.status === 'WALKOVER'
      if (played && (row.teamAId !== teamAId || row.teamBId !== teamBId))
        throw new ConflictException({
          code: 'DOWNSTREAM_PLAYED',
          message:
            'Un match suivant est déjà joué avec l’ancien vainqueur : corrige d’abord ce match',
        })
      let status = row.status
      let winnerId = row.winnerId
      if (!played) {
        const bye =
          ('bye' in a && 'team' in b) || ('bye' in b && 'team' in a) || ('bye' in a && 'bye' in b)
        if (bye) {
          status = 'NOT_PLAYED'
          winnerId = teamAId ?? teamBId
        } else {
          status =
            teamAId && teamBId
              ? row.status === 'CALLED' || row.status === 'IN_PROGRESS'
                ? row.status
                : 'READY'
              : 'PENDING'
          winnerId = null
        }
      }
      const done = played || status === 'NOT_PLAYED'
      const winner: Value = done
        ? winnerId
          ? { team: winnerId }
          : { bye: true }
        : { pending: true }
      const loserId = winnerId === teamAId ? teamBId : teamAId
      const loser: Value = done
        ? loserId && played
          ? { team: loserId }
          : { bye: true }
        : { pending: true }
      results.set(id, { winner, loser })
      if (
        row.teamAId !== teamAId ||
        row.teamBId !== teamBId ||
        row.status !== status ||
        row.winnerId !== winnerId
      )
        await tx.match.update({
          where: { id: row.id },
          data: { teamAId, teamBId, status, winnerId },
        })
    }
  }

  async view(tournamentId: string, eventId: string) {
    const stage = await this.prisma.stage.findFirst({
      where: { eventId, type: 'BRACKET', event: { tournamentId } },
      include: { matches: true },
    })
    if (!stage)
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Pas encore de tableau pour cette épreuve',
      })
    const layout = stage.layout as unknown as BracketLayout
    const template = drawTemplate(layout.format, layout.size)
    const teams = await this.prisma.team.findMany({
      where: { id: { in: layout.placement.filter((t): t is string => !!t) } },
      include: { members: { include: { player: true }, orderBy: { position: 'asc' } } },
    })
    const label = new Map(
      teams.map((t) => [t.id, t.members.map((m) => m.player.lastName).join(' / ')]),
    )
    const byKey = new Map(stage.matches.map((m) => [`${m.round}:${m.order}`, m]))
    const places = new Map<string, number>()
    const matches = [...templateKeys(template).values()].flatMap(({ round, order, match: tm }) => {
      const m = byKey.get(`${round}:${order}`)
      if (!m) return []
      if (m.status === 'FINISHED' || m.status === 'WALKOVER') {
        const loser = m.winnerId === m.teamAId ? m.teamBId : m.teamAId
        if (tm.winnerPlace !== undefined && m.winnerId) places.set(m.winnerId, tm.winnerPlace)
        if (tm.loserPlace !== undefined && loser) places.set(loser, tm.loserPlace)
      }
      return [
        {
          id: m.id,
          round,
          order,
          section: tm.section,
          label: roundLabel(template, tm),
          teamAId: m.teamAId,
          teamBId: m.teamBId,
          teamA: m.teamAId ? (label.get(m.teamAId) ?? null) : null,
          teamB: m.teamBId ? (label.get(m.teamBId) ?? null) : null,
          status: m.status,
          score: (m.score as { a: number; b: number }[] | null) ?? null,
          winnerId: m.winnerId,
          version: m.version,
        },
      ]
    })
    return {
      stageId: stage.id,
      format: layout.format,
      size: layout.size,
      seed: layout.seed,
      matches,
      places: [...places]
        .map(([teamId, place]) => ({ teamId, label: label.get(teamId) ?? '', place }))
        .sort((x, y) => x.place - y.place),
    }
  }
}
