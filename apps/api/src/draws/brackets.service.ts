import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import {
  type AgeGroup,
  allowedFormats,
  bracketFormatIssues,
  categoryPoints,
  type DrawFormat,
  type DrawRow,
  type DrawTemplate,
  drawPlaces,
  drawTemplate,
  generateDraw,
  isDecided,
  MAX_TEAMS,
  type MatchFormatCode,
  MIN_TEAMS,
  minMatchesPerPair,
  poolsToBracket,
  potSlots,
  resolveDraw,
  roundLabel,
} from '@padelja/fft-rules'
import {
  canEditEvents,
  type DrawProof,
  type DrawProofPair,
  drawProofText,
  printName,
  WALKOVER_KIND_LABEL,
} from '@padelja/shared'
import { Prisma } from '../generated/prisma/client'
import { LiveGateway } from '../live/live.gateway'
import { PrismaService } from '../prisma/prisma.service'
import { eventLabel } from '../public/registration.mails'
import {
  FORMAT_LOCKED,
  formatOf,
  isLocked,
  raisedFormat,
  requiredFormat,
  respectsMinimum,
} from './match-formats'
import { loadPoolTables, parseWalkover } from './pool-tables'

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex')

type Tx = Prisma.TransactionClient
export type BracketLayout = {
  kind: 'bracket'
  format: DrawFormat
  size: number
  seed: string
  placement: (string | null)[]
  /** Tirage en direct (PJA-90) : paires dans l'ordre d'entrée et nombre déjà révélé. */
  reveal?: { order: string[]; shown: number } | null
  /** Tirage certifié (PJA-114) : paires au moment du tirage, horodatage et empreinte SHA-256. */
  proof?: { generatedAt: string; fingerprint: string; pairs: DrawProofPair[] }
  /** Sortie de poules : qualifiés de chaque poule, dans l'ordre du classement, au moment du tirage. */
  qualified?: string[][]
}
type MatchRow = {
  id: string
  round: number
  order: number
  status: string
  teamAId: string | null
  teamBId: string | null
  winnerId: string | null
  walkoverReason: string | null
}

const toRow = (m: MatchRow, cancelled = false): DrawRow => ({
  status: m.status,
  teamA: m.teamAId,
  teamB: m.teamBId,
  winner: m.winnerId,
  walkover: parseWalkover(m.walkoverReason),
  cancelled,
})

/** Matchs en base rangés par identifiant du gabarit, pour le moteur de tableaux. */
function toRows(t: DrawTemplate, matches: readonly MatchRow[], cancelled = new Set<string>()) {
  const byKey = new Map(matches.map((m) => [`${m.round}:${m.order}`, m]))
  return new Map(
    [...templateKeys(t)].flatMap(([id, { round, order }]): [string, DrawRow][] => {
      const m = byKey.get(`${round}:${order}`)
      return m ? [[id, toRow(m, cancelled.has(m.id))]] : []
    }),
  )
}

export async function forfeitedTeams(tx: Tx, eventId: string) {
  const regs = await tx.registration.findMany({ where: { eventId, forfeitedAt: { not: null } } })
  return new Map(
    regs.map((r) => [
      r.teamId,
      { justified: r.forfeitJustified ?? false, reason: r.forfeitReason },
    ]),
  )
}

/** Matchs dont le W.O. a été annulé à la main : le forfait en cascade ne s'y applique plus. */
export async function cancelledWalkovers(tx: Tx, matchIds: string[]) {
  const events = await tx.matchEvent.findMany({
    where: { matchId: { in: matchIds }, type: 'WALKOVER_CANCELLED' },
  })
  return new Set(events.map((e) => e.matchId))
}

/** « W.O. justifié · blessure » depuis le motif stocké. */
export function walkoverLabel(raw: string | null) {
  if (!raw) return null
  try {
    const w = JSON.parse(raw) as {
      kind: keyof typeof WALKOVER_KIND_LABEL
      justified: boolean
      reason?: string
    }
    return [
      WALKOVER_KIND_LABEL[w.kind] ?? w.kind,
      w.justified ? 'justifié' : 'non justifié',
      w.reason,
    ]
      .filter(Boolean)
      .join(' · ')
  } catch {
    return raw
  }
}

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
  constructor(
    private readonly prisma: PrismaService,
    private readonly live: LiveGateway,
  ) {}

  async generate(
    tournamentId: string,
    eventId: string,
    userId: string,
    format: DrawFormat,
    confirm = false,
  ) {
    const event = await this.prisma.event.findFirst({
      where: { id: eventId, tournamentId },
      include: { tournament: true },
    })
    if (!event) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Épreuve introuvable' })
    const poolTables = await loadPoolTables(this.prisma, eventId)
    // Plusieurs poules : le tableau final n'accueille que les qualifiés, une fois les poules finies
    const fromPools = poolTables && poolTables.pools.length > 1 ? poolTables : null
    const running = ['DRAWS_PUBLISHED', 'IN_PROGRESS'].includes(event.tournament.status)
    if (!canEditEvents(event.tournament.status) && !(fromPools && running))
      throw new ConflictException({
        code: 'TOURNAMENT_LOCKED',
        message: 'Tableaux publiés : le tableau est figé',
      })
    if (fromPools && !fromPools.finished)
      throw new ConflictException({
        code: 'POOLS_NOT_FINISHED',
        message:
          'Le tableau final accueille les 2 premiers de chaque poule : termine d’abord les matchs de poule',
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
      where: {
        stage: { eventId, type: 'BRACKET' },
        status: { in: ['IN_PROGRESS', 'FINISHED', 'WALKOVER'] },
      },
    })
    if (existing)
      throw new ConflictException({
        code: 'DRAW_STARTED',
        message: 'Des matchs du tableau sont joués : régénération impossible',
      })
    // Contrôle du format (PJA-117) quand le tableau est la seule phase de l'épreuve
    const issues =
      poolTables || regs.length < MIN_TEAMS || regs.length > MAX_TEAMS
        ? []
        : bracketFormatIssues(
            format,
            regs.length,
            minMatchesPerPair(raisedFormat(event, null) ?? (event.matchFormat as MatchFormatCode)),
          )
    if (issues.length && !confirm)
      throw new ConflictException({
        code: 'FORMAT_NOT_COMPLIANT',
        message: `${issues.join(' ; ')}. Confirmer quand même ?`,
      })
    let draw: Pick<ReturnType<typeof generateDraw>, 'template' | 'placement'>
    try {
      if (fromPools) {
        const placement = poolsToBracket(fromPools.qualified, 2, event.drawSeed)
        draw = { template: drawTemplate(format, placement.length), placement }
      } else
        draw = generateDraw(
          format,
          regs.map((r) => r.teamId),
          event.drawSeed,
        )
    } catch (e) {
      throw new ConflictException({ code: 'TEAM_COUNT', message: (e as Error).message })
    }
    const generatedAt = new Date().toISOString()
    const pairs = await this.proofPairs(eventId)
    const fingerprint = sha256(
      drawProofText({
        eventId,
        format,
        size: draw.template.size,
        drawSeed: event.drawSeed,
        generatedAt,
        pairs,
      }),
    )
    const layout: BracketLayout = {
      kind: 'bracket',
      format,
      size: draw.template.size,
      seed: event.drawSeed,
      placement: draw.placement,
      // Le tirage certifié rejoue l'ordre d'entrée : sans objet après des poules
      ...(fromPools
        ? { qualified: fromPools.qualified }
        : { proof: { generatedAt, fingerprint, pairs } }),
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
          matches: {
            create: [...keys.values()].map(({ round, order, match }) => ({
              round,
              order,
              matchFormat: raisedFormat(event, match.section),
            })),
          },
        },
      })
      await this.propagate(tx, stage.id)
      // Après des poules, l'épreuve garde sa formule « poules + tableau »
      if (!poolTables)
        await tx.event.update({
          where: { id: eventId },
          data: { drawFormat: `${format}-${draw.template.size}` },
        })
      await tx.tournamentLog.create({
        data: {
          tournamentId,
          userId,
          action: 'draw.generated',
          details: {
            eventId,
            format,
            size: draw.template.size,
            seed: event.drawSeed,
            fingerprint,
            generatedAt,
          },
        },
      })
    })
    return this.view(tournamentId, eventId)
  }

  /** Paires entrées dans le tableau, telles qu'affichées au public (noms masqués compris), par ordre d'entrée. */
  async proofPairs(eventId: string): Promise<DrawProofPair[]> {
    const regs = await this.prisma.registration.findMany({
      where: { eventId, status: { in: ['CONFIRMED', 'WILDCARD'] }, seed: { not: null } },
      orderBy: { seed: 'asc' },
      include: {
        team: { include: { members: { include: { player: true }, orderBy: { position: 'asc' } } } },
      },
    })
    return regs.map((r) => ({
      seed: r.seed as number,
      teamId: r.teamId,
      label: r.team.members.map((m) => printName(m.player)).join(' / '),
      weight: r.weight,
    }))
  }

  /** Preuve publique du tirage (PJA-114) : de quoi recalculer l'empreinte et rejouer le tirage. */
  async proof(code: string, eventId: string): Promise<DrawProof> {
    const stage = await this.prisma.stage.findFirst({
      where: {
        type: 'BRACKET',
        eventId,
        event: {
          tournament: {
            code: code.toUpperCase(),
            status: { notIn: ['DRAFT', 'CANCELLED'] },
            deletedAt: null,
          },
        },
      },
      include: { event: true },
    })
    const layout = stage?.layout as BracketLayout | undefined
    if (!stage || !layout?.proof)
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Pas de tirage certifié pour cette épreuve',
      })
    const base = {
      eventId,
      format: layout.format,
      size: layout.size,
      drawSeed: layout.seed,
      generatedAt: layout.proof.generatedAt,
    }
    return {
      ...base,
      event: eventLabel(stage.event),
      fingerprint: layout.proof.fingerprint,
      pairs: layout.proof.pairs,
      placement: layout.placement,
      currentFingerprint: sha256(drawProofText({ ...base, pairs: await this.proofPairs(eventId) })),
    }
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
    const cancelled = await cancelledWalkovers(
      tx,
      stage.matches.map((m) => m.id),
    )
    const { rows, conflict } = resolveDraw(
      template,
      layout.placement,
      toRows(template, stage.matches, cancelled),
      await forfeitedTeams(tx, stage.eventId),
    )
    if (conflict)
      throw new ConflictException({
        code: 'DOWNSTREAM_PLAYED',
        message:
          'Un match suivant est déjà joué avec l’ancien vainqueur : corrige d’abord ce match',
      })
    for (const [id, { round, order }] of templateKeys(template)) {
      const row = byKey.get(`${round}:${order}`)
      const now = rows.get(id)
      if (!row || !now) continue
      const next = {
        teamAId: now.teamA,
        teamBId: now.teamB,
        status: now.status as typeof row.status,
        winnerId: now.winner,
        walkoverReason: now.walkover?.auto ? JSON.stringify(now.walkover) : row.walkoverReason,
      }
      if (!now.walkover) next.walkoverReason = null
      const keys = Object.keys(next) as (keyof typeof next)[]
      if (keys.every((k) => row[k] === next[k])) continue
      const replaced =
        (!!row.teamAId && row.teamAId !== now.teamA) || (!!row.teamBId && row.teamBId !== now.teamB)
      await tx.match.update({
        where: { id: row.id },
        data: {
          ...next,
          // Paire remplacée : un score préparé sur un autre appareil avec l'ancienne paire est refusé,
          // et la saisie des joueurs repart de zéro
          ...(replaced && {
            version: { increment: 1 },
            proposedScore: Prisma.DbNull,
            proposedBy: null,
            scoreDispute: false,
          }),
        },
      })
      if (now.walkover?.auto)
        await tx.matchEvent.create({
          data: {
            operationId: randomUUID(),
            matchId: row.id,
            type: 'WALKOVER_AUTO',
            payload: { forfeit: true, winnerId: now.winner },
          },
        })
    }
  }

  /**
   * Score de poule corrigé après le tirage du tableau final : si les qualifiés changent, le tableau est
   * refait avec la même graine. Refusé si un match du tableau est lancé ou joué.
   */
  async syncWithPools(tx: Tx, eventId: string) {
    const stage = await tx.stage.findFirst({
      where: { eventId, type: 'BRACKET' },
      include: { matches: true },
    })
    const layout = stage?.layout as unknown as BracketLayout | undefined
    if (!stage || !layout?.qualified) return
    const tables = await loadPoolTables(tx, eventId)
    // Un match de poule rouvert : on attend son nouveau résultat
    if (!tables?.finished) return
    if (JSON.stringify(tables.qualified) === JSON.stringify(layout.qualified)) return
    const placement = poolsToBracket(tables.qualified, 2, layout.seed)
    if (stage.matches.some((m) => m.status === 'IN_PROGRESS' || isDecided(toRow(m))))
      throw new ConflictException({
        code: 'BRACKET_STARTED',
        message:
          'Cette correction change les qualifiés alors que le tableau final a commencé : annule d’abord les matchs du tableau',
      })
    // Nombre de qualifiés différent : le tableau n'a plus la bonne taille, le JAP le régénère
    if (placement.length !== layout.size) {
      await tx.stage.delete({ where: { id: stage.id } })
      return
    }
    await tx.stage.update({
      where: { id: stage.id },
      data: {
        layout: {
          ...layout,
          placement,
          qualified: tables.qualified,
          reveal: null,
        } as unknown as Prisma.InputJsonValue,
      },
    })
    await this.propagate(tx, stage.id)
  }

  /** `pub` : noms de la vue publique (mineurs et joueurs masqués). */
  async view(tournamentId: string, eventId: string, pub = false) {
    const stage = await this.prisma.stage.findFirst({
      where: { eventId, type: 'BRACKET', event: { tournamentId } },
      include: {
        matches: { include: { court: true } },
        event: { include: { tournament: true } },
      },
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
      teams.map((t) => [t.id, t.members.map((m) => printName(m.player, pub)).join(' / ')]),
    )
    // Tirage en direct : la vue publique ne montre que les paires déjà révélées
    const hidden = new Set(
      pub && layout.reveal ? layout.reveal.order.slice(layout.reveal.shown) : [],
    )
    const show = (id: string | null) => (id && !hidden.has(id) ? id : null)
    const byKey = new Map(stage.matches.map((m) => [`${m.round}:${m.order}`, m]))
    const places = drawPlaces(template, layout.placement, toRows(template, stage.matches), {
      forfeits: await forfeitedTeams(this.prisma, eventId),
      playedBefore: (await loadPoolTables(this.prisma, eventId))?.played,
      lenientClassification: categoryPoints(stage.event.category) >= 1000,
    })
    const matches = [...templateKeys(template).values()].flatMap(({ round, order, match: tm }) => {
      const m = byKey.get(`${round}:${order}`)
      if (!m) return []
      return [
        {
          id: m.id,
          round,
          order,
          section: tm.section,
          matchFormat: formatOf(m, stage.event),
          label: roundLabel(template, tm),
          teamAId: show(m.teamAId),
          teamBId: show(m.teamBId),
          teamA: show(m.teamAId) ? (label.get(m.teamAId as string) ?? null) : null,
          teamB: show(m.teamBId) ? (label.get(m.teamBId as string) ?? null) : null,
          status: m.status,
          score: (m.score as { a: number; b: number }[] | null) ?? null,
          winnerId: m.winnerId,
          walkover: walkoverLabel(m.walkoverReason),
          version: m.version,
          scheduledAt: m.scheduledAt?.toISOString() ?? null,
          court: m.court?.name ?? null,
        },
      ]
    })
    return {
      stageId: stage.id,
      matchFormat: stage.event.matchFormat,
      format: layout.format,
      size: layout.size,
      seed: layout.seed,
      matches,
      rounds: [...new Set(matches.map((m) => m.section))].map((section) => {
        const list = matches.filter((m) => m.section === section)
        return {
          section,
          label: list[0]?.label ?? '',
          // Un tour entamé peut mêler deux formats : on montre celui des matchs restants
          matchFormat: (list.find((m) => !isLocked(m.status)) ?? list[0])?.matchFormat ?? '',
          min: requiredFormat(stage.event, section),
          locked: list.some((m) => isLocked(m.status)),
        }
      }),
      places: [...places]
        .map(([teamId, place]) => ({ teamId, label: label.get(teamId) ?? '', place }))
        .sort((x, y) => x.place - y.place),
      reveal: layout.reveal ? await this.revealView(eventId, layout, label) : null,
    }
  }

  /** Format d'un tour choisi par le JAP (PJA-137) : supérieur librement, sous le minimum FFT s'il confirme. */
  async setFormat(
    tournamentId: string,
    eventId: string,
    userId: string,
    input: { section: string; matchFormat: MatchFormatCode; confirm: boolean },
  ) {
    const stage = await this.prisma.stage.findFirst({
      where: { eventId, type: 'BRACKET', event: { tournamentId } },
      include: { matches: true, event: { include: { tournament: true } } },
    })
    const layout = stage?.layout as unknown as BracketLayout | undefined
    if (!stage || !layout)
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Pas encore de tableau pour cette épreuve',
      })
    const { event } = stage
    const { section, matchFormat } = input
    const keys = new Set(
      [...templateKeys(drawTemplate(layout.format, layout.size)).values()]
        .filter((k) => k.match.section === section)
        .map((k) => `${k.round}:${k.order}`),
    )
    const matches = stage.matches.filter((m) => keys.has(`${m.round}:${m.order}`))
    if (!matches.length)
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Tour introuvable' })
    if (matches.some((m) => isLocked(m.status)))
      throw new ConflictException({
        code: 'ROUND_STARTED',
        message: 'Un match de ce tour est lancé ou joué : son format ne change plus',
      })
    if (
      !allowedFormats(event.ageGroup as AgeGroup, event.tournament.rulesVersion).includes(
        matchFormat,
      )
    )
      throw new ConflictException({
        code: 'FORMAT_NOT_ALLOWED',
        message: `Format ${matchFormat} interdit en ${event.ageGroup} (point décisif obligatoire chez les jeunes)`,
      })
    const below = !respectsMinimum(event, section, matchFormat)
    if (below && !input.confirm)
      throw new ConflictException({
        code: 'FORMAT_BELOW_MINIMUM',
        message: `Le cahier des charges FFT demande au moins le format ${requiredFormat(event, section)} pour ce tour. Confirmer quand même ?`,
      })
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.match.updateMany({
        where: {
          id: { in: matches.map((m) => m.id) },
          status: { notIn: [...FORMAT_LOCKED] },
        },
        data: {
          matchFormat: matchFormat === event.matchFormat ? null : matchFormat,
          version: { increment: 1 },
        },
      })
      // Un match du tour a été lancé entre la lecture et l'écriture
      if (count !== matches.length)
        throw new ConflictException({
          code: 'ROUND_STARTED',
          message: 'Un match de ce tour est lancé ou joué : son format ne change plus',
        })
      await tx.tournamentLog.create({
        data: {
          tournamentId,
          userId,
          action: 'draw.format',
          details: { eventId, section, matchFormat, belowMinimum: below },
        },
      })
    })
    this.live.publish(tournamentId, 'schedule.changed')
    return this.view(tournamentId, eventId)
  }

  /** Règles du cahier des charges appliquées par le tournoi (PJA-137). */
  async fftSettings(tournamentId: string) {
    const t = await this.prisma.tournament.findUniqueOrThrow({
      where: { id: tournamentId },
      select: { fftMinFormats: true, fftNewBalls: true },
    })
    return { minFormats: t.fftMinFormats, newBalls: t.fftNewBalls }
  }

  async setFftSettings(
    tournamentId: string,
    userId: string,
    input: { minFormats: boolean; newBalls: boolean },
  ) {
    await this.prisma.tournament.update({
      where: { id: tournamentId },
      data: {
        fftMinFormats: input.minFormats,
        fftNewBalls: input.newBalls,
        logs: { create: { userId, action: 'fft.rules', details: input } },
      },
    })
    this.live.publish(tournamentId, 'schedule.changed')
    return this.fftSettings(tournamentId)
  }

  private async revealView(eventId: string, layout: BracketLayout, label: Map<string, string>) {
    const reveal = layout.reveal as { order: string[]; shown: number }
    const regs = await this.prisma.registration.findMany({
      where: { eventId, teamId: { in: reveal.order } },
      select: { teamId: true, weight: true },
    })
    const weight = new Map(regs.map((r) => [r.teamId, r.weight]))
    let end = 0
    const pots = potSlots(layout.size)
      .map((p) => (end += p.length))
      .map((n) => Math.min(n, reveal.order.length))
      .filter((n, i, all) => n > 0 && all.indexOf(n) === i)
    return {
      shown: reveal.shown,
      total: reveal.order.length,
      pots,
      teams: reveal.order.slice(0, reveal.shown).map((teamId) => ({
        teamId,
        label: label.get(teamId) ?? '',
        weight: weight.get(teamId) ?? null,
        slot: layout.placement.indexOf(teamId) + 1,
      })),
    }
  }

  /** Tirage en direct (PJA-90) : le JAP révèle les paires une à une ou par chapeau, sans changer le tirage. */
  async reveal(
    tournamentId: string,
    eventId: string,
    userId: string,
    action: 'start' | 'next' | 'pot' | 'all' | 'stop',
  ) {
    const stage = await this.prisma.stage.findFirst({
      where: { eventId, type: 'BRACKET', event: { tournamentId } },
    })
    if (!stage)
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Pas encore de tableau pour cette épreuve',
      })
    const layout = stage.layout as unknown as BracketLayout
    let reveal = layout.reveal ?? null
    if (action === 'start') {
      const regs = await this.prisma.registration.findMany({
        where: { eventId, teamId: { in: layout.placement.filter((t): t is string => !!t) } },
        orderBy: { seed: 'asc' },
        select: { teamId: true },
      })
      reveal = { order: regs.map((r) => r.teamId), shown: 0 }
    } else if (!reveal) {
      throw new ConflictException({
        code: 'NO_REVEAL',
        message: 'Lance d’abord le tirage en direct',
      })
    } else if (action === 'stop') {
      reveal = null
    } else {
      const total = reveal.order.length
      let end = 0
      const nextPot = potSlots(layout.size)
        .map((p) => (end += p.length))
        .find((n) => n > (reveal as { shown: number }).shown)
      const shown =
        action === 'next' ? reveal.shown + 1 : action === 'pot' ? (nextPot ?? total) : total
      reveal = { ...reveal, shown: Math.min(shown, total) }
    }
    await this.prisma.$transaction([
      this.prisma.stage.update({
        where: { id: stage.id },
        data: { layout: { ...layout, reveal } as unknown as Prisma.InputJsonValue },
      }),
      ...(action === 'start' || action === 'stop' || reveal?.shown === reveal?.order.length
        ? [
            this.prisma.tournamentLog.create({
              data: {
                tournamentId,
                userId,
                action: action === 'start' ? 'draw.reveal.started' : 'draw.reveal.ended',
                details: { eventId, seed: layout.seed },
              },
            }),
          ]
        : []),
    ])
    this.live.publish(tournamentId, 'draw.changed')
    return this.view(tournamentId, eventId)
  }

  /** Relance du tirage avant publication (PJA-90) : nouvelle graine, journalisée avec l'ancienne. */
  async reseed(tournamentId: string, eventId: string, userId: string) {
    const stage = await this.prisma.stage.findFirst({
      where: { eventId, type: 'BRACKET', event: { tournamentId } },
      include: { event: true },
    })
    if (!stage)
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Pas encore de tableau pour cette épreuve',
      })
    const status = (await this.prisma.tournament.findUniqueOrThrow({ where: { id: tournamentId } }))
      .status
    if (!canEditEvents(status))
      throw new ConflictException({
        code: 'TOURNAMENT_LOCKED',
        message: 'Tableaux publiés : le tirage ne se relance plus',
      })
    const layout = stage.layout as unknown as BracketLayout
    const oldSeed = stage.event.drawSeed
    const seed = randomBytes(6).toString('hex')
    await this.prisma.event.update({ where: { id: eventId }, data: { drawSeed: seed } })
    try {
      await this.generate(tournamentId, eventId, userId, layout.format, true)
    } catch (e) {
      await this.prisma.event.update({ where: { id: eventId }, data: { drawSeed: oldSeed } })
      throw e
    }
    await this.prisma.tournamentLog.create({
      data: { tournamentId, userId, action: 'draw.reseeded', details: { eventId, oldSeed, seed } },
    })
    // Relance pendant un tirage en direct : on repart de zéro
    if (layout.reveal) return this.reveal(tournamentId, eventId, userId, 'start')
    this.live.publish(tournamentId, 'draw.changed')
    return this.view(tournamentId, eventId)
  }
}
