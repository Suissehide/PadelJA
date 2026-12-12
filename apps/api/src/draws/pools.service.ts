import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import {
  type MatchFormatCode,
  type PoolResult,
  poolCount,
  poolPlacement,
  poolRounds,
  poolStandings,
  validateScore,
} from '@padelja/fft-rules'
import { canEditEvents, printName } from '@padelja/shared'
import type { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { walkoverLabel } from './brackets.service'

type Layout = { kind: 'pools'; seed: string; method: string; pools: string[][] }
const NAMES = 'ABCDEFGHIJKLMNOP'
/** Numéro d’ordre d’un match de poule : poule × 100 + rang dans le tour (unique par tour). */
export const ORDER_STEP = 100

/** Sets comptés au classement : super jeu décisif = 1 jeu à 0 (score déjà contrôlé à la saisie). */
function rankingSets(format: MatchFormatCode, score: unknown) {
  const sets = (score as { a: number; b: number }[] | null) ?? []
  const check = validateScore(format, sets)
  return check.ok ? check.rankingSets : sets.map((s) => ({ a: s.a, b: s.b }))
}

/** Abandon = match joué (score partiel) ; W.O. et disqualification ont leurs propres points. */
function outcome(status: string, reason: string | null): PoolResult<string>['outcome'] {
  if (status !== 'WALKOVER') return 'PLAYED'
  const kind = reason ? (JSON.parse(reason) as { kind?: string }).kind : 'WALKOVER'
  return kind === 'RETIREMENT' ? 'PLAYED' : kind === 'DISQUALIFIED' ? 'DISQUALIFIED' : 'WALKOVER'
}

/** Poules d'une épreuve : génération depuis l'ordre d'entrée, classement recalculé à chaque score. */
@Injectable()
export class PoolsService {
  constructor(private readonly prisma: PrismaService) {}

  async generate(
    tournamentId: string,
    eventId: string,
    userId: string,
    method: 'serpentine' | 'byRank' | 'draw' | 'manual',
    manual?: string[][],
  ) {
    const event = await this.prisma.event.findFirst({
      where: { id: eventId, tournamentId },
      include: { tournament: true },
    })
    if (!event) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Épreuve introuvable' })
    if (!canEditEvents(event.tournament.status))
      throw new ConflictException({
        code: 'TOURNAMENT_LOCKED',
        message: 'Tableaux publiés : les poules sont figées',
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
    if (regs.length < 3)
      throw new ConflictException({ code: 'TOO_FEW_TEAMS', message: 'Il faut au moins 3 paires' })
    const existing = await this.prisma.stage.findMany({
      where: { eventId, type: 'POOL' },
      include: { matches: true },
    })
    if (
      existing.some((s) =>
        s.matches.some((m) => m.status === 'FINISHED' || m.status === 'WALKOVER'),
      )
    )
      throw new ConflictException({
        code: 'POOLS_STARTED',
        message: 'Des matchs de poule sont joués : régénération impossible',
      })

    let pools: (typeof regs)[]
    if (method === 'manual') {
      // Placement du JAP : chaque paire confirmée exactement une fois
      const byId = new Map(regs.map((r) => [r.id, r]))
      const ids = manual?.flat() ?? []
      if (
        ids.length !== regs.length ||
        new Set(ids).size !== ids.length ||
        ids.some((id) => !byId.has(id))
      )
        throw new ConflictException({
          code: 'BAD_PLACEMENT',
          message: 'Placement manuel incomplet : chaque paire doit figurer dans une seule poule',
        })
      pools = (manual ?? []).map((p) => p.map((id) => byId.get(id) as (typeof regs)[number]))
    } else pools = poolPlacement(regs, poolCount(regs.length), method, event.drawSeed)
    const layout: Layout = {
      kind: 'pools',
      seed: event.drawSeed,
      method,
      pools: pools.map((p) => p.map((r) => r.id)),
    }
    const matches = pools.flatMap((pool, p) =>
      poolRounds(pool.length).flatMap((round, r) =>
        round.map(([i, j], k) => ({
          round: r + 1,
          order: p * ORDER_STEP + k,
          teamAId: pool[i]?.teamId as string,
          teamBId: pool[j]?.teamId as string,
          status: 'READY' as const,
        })),
      ),
    )
    const last = await this.prisma.stage.aggregate({ where: { eventId }, _max: { position: true } })
    await this.prisma.$transaction([
      this.prisma.stage.deleteMany({ where: { eventId, type: 'POOL' } }),
      this.prisma.stage.create({
        data: {
          eventId,
          type: 'POOL',
          name: 'Poules',
          position: (last._max.position ?? 0) + 1,
          layout: layout as unknown as Prisma.InputJsonValue,
          matches: { create: matches },
        },
      }),
      this.prisma.tournamentLog.create({
        data: {
          tournamentId,
          userId,
          action: 'pools.generated',
          details: { eventId, method, seed: event.drawSeed, pools: pools.map((p) => p.length) },
        },
      }),
    ])
    return this.view(tournamentId, eventId)
  }

  /** `pub` : noms de la vue publique (mineurs et joueurs masqués). */
  async view(tournamentId: string, eventId: string, pub = false) {
    const stage = await this.prisma.stage.findFirst({
      where: { eventId, type: 'POOL', event: { tournamentId } },
      include: {
        event: true,
        matches: { orderBy: [{ round: 'asc' }, { order: 'asc' }], include: { court: true } },
      },
    })
    if (!stage)
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Pas encore de poules pour cette épreuve',
      })
    const layout = stage.layout as unknown as Layout
    const regs = await this.prisma.registration.findMany({
      where: { id: { in: layout.pools.flat() } },
      include: {
        team: { include: { members: { include: { player: true }, orderBy: { position: 'asc' } } } },
      },
    })
    const byId = new Map(regs.map((r) => [r.id, r]))
    return {
      stageId: stage.id,
      matchFormat: stage.event.matchFormat,
      seed: layout.seed,
      method: layout.method,
      pools: layout.pools.map((ids, p) => {
        const teams = ids.flatMap((id) => {
          const r = byId.get(id)
          return r
            ? [
                {
                  registrationId: r.id,
                  teamId: r.teamId,
                  label: r.team.members.map((m) => printName(m.player, pub)).join(' / '),
                  weight: r.weight,
                  seed: r.seed,
                },
              ]
            : []
        })
        const matches = stage.matches.filter((m) => Math.floor(m.order / ORDER_STEP) === p)
        const results: PoolResult<string>[] = matches
          .filter((m) => (m.status === 'FINISHED' || m.status === 'WALKOVER') && m.winnerId)
          .map((m) => ({
            a: m.teamAId as string,
            b: m.teamBId as string,
            winner: m.winnerId as string,
            sets: rankingSets(stage.event.matchFormat as MatchFormatCode, m.score),
            outcome: outcome(m.status, m.walkoverReason),
          }))
        const standings = poolStandings(
          teams.map((t) => t.teamId),
          results,
          `${layout.seed}:${p}`,
        )
        return {
          name: NAMES[p] ?? String(p + 1),
          teams,
          matches: matches.map((m) => ({
            id: m.id,
            round: m.round,
            teamAId: m.teamAId as string,
            teamBId: m.teamBId as string,
            status: m.status,
            score: (m.score as { a: number; b: number }[] | null) ?? null,
            winnerId: m.winnerId,
            walkover: walkoverLabel(m.walkoverReason),
            version: m.version,
            scheduledAt: m.scheduledAt?.toISOString() ?? null,
            court: m.court?.name ?? null,
          })),
          standings: standings.map(({ team, ...s }) => ({ teamId: team, ...s })),
        }
      }),
    }
  }
}
