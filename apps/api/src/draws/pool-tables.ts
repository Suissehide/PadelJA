import {
  completeSets,
  type MatchFormatCode,
  type PoolResult,
  poolStandings,
  validateScore,
  type Walkover,
} from '@padelja/fft-rules'
import type { Prisma } from '../generated/prisma/client'
import { formatOf } from './match-formats'

export type PoolsLayout = { kind: 'pools'; seed: string; method: string; pools: string[][] }
/** Numéro d’ordre d’un match de poule : poule × 100 + rang dans le tour (unique par tour). */
export const ORDER_STEP = 100
/** Qualifiés par poule pour le tableau final. */
export const QUALIFIED_PER_POOL = 2

type Reg = {
  id: string
  teamId: string
  forfeitedAt: Date | null
  forfeitJustified: boolean | null
}
type MatchRow = {
  matchFormat: string | null
  order: number
  status: string
  teamAId: string | null
  teamBId: string | null
  winnerId: string | null
  score: unknown
  walkoverReason: string | null
}

export function parseWalkover(raw: string | null): Walkover | null {
  if (!raw) return null
  try {
    return JSON.parse(raw) as Walkover
  } catch {
    return null
  }
}

/** Résultat compté au classement ; null si le match n'est pas joué ou n'a pas eu lieu (météo). */
function toResult(m: MatchRow, eventFormat: MatchFormatCode): PoolResult<string> | null {
  const [a, b] = [m.teamAId as string, m.teamBId as string]
  const format = formatOf(m, { matchFormat: eventFormat })
  // Deux paires forfait l'une contre l'autre : défaite par W.O. des deux côtés
  if (m.status === 'NOT_PLAYED')
    return parseWalkover(m.walkoverReason)?.auto ? { a, b, winner: null, sets: [] } : null
  if ((m.status !== 'FINISHED' && m.status !== 'WALKOVER') || !m.winnerId) return null
  const kind =
    m.status === 'WALKOVER' ? (parseWalkover(m.walkoverReason)?.kind ?? 'WALKOVER') : null
  const score = (m.score as { a: number; b: number }[] | null) ?? []
  const base = { a, b, winner: m.winnerId }
  if (kind === 'WALKOVER' || kind === 'DISQUALIFIED') return { ...base, sets: [], outcome: kind }
  if (kind === 'RETIREMENT')
    return { ...base, sets: completeSets(format, score, m.winnerId === a ? 'a' : 'b') }
  // Super jeu décisif = 1 jeu à 0 (score déjà contrôlé à la saisie)
  const check = validateScore(format, score)
  return { ...base, sets: check.ok ? check.rankingSets : score.map((s) => ({ a: s.a, b: s.b })) }
}

/** Classement de chaque poule, avec les paires exclues (absence non justifiée) et l'avancement. */
export function poolTables(
  layout: PoolsLayout,
  regs: readonly Reg[],
  matches: readonly MatchRow[],
  format: MatchFormatCode,
) {
  const teamOf = new Map(regs.map((r) => [r.id, r.teamId]))
  const out = new Set(
    matches.flatMap((m) => {
      const w = m.status === 'WALKOVER' ? parseWalkover(m.walkoverReason) : null
      return w?.kind === 'WALKOVER' && !w.justified
        ? [m.teamAId, m.teamBId].filter((t): t is string => !!t && t !== m.winnerId)
        : []
    }),
  )
  // Deux forfaits l'un contre l'autre : chaque paire selon sa propre justification
  for (const m of matches)
    if (m.status === 'NOT_PLAYED' && parseWalkover(m.walkoverReason)?.auto)
      for (const r of regs)
        if (r.forfeitJustified === false && [m.teamAId, m.teamBId].includes(r.teamId))
          out.add(r.teamId)
  const pools = layout.pools.map((ids, p) => {
    const teams = ids.flatMap((id) => teamOf.get(id) ?? [])
    const mine = matches.filter((m) => Math.floor(m.order / ORDER_STEP) === p)
    return {
      standings: poolStandings(
        teams,
        mine.flatMap((m) => toResult(m, format) ?? []),
        `${layout.seed}:${p}`,
        // Score forfaitaire au format des poules, relevé au minimum FFT le cas échéant
        { format: mine[0] ? formatOf(mine[0], { matchFormat: format }) : format, out },
      ),
    }
  })
  return {
    pools,
    out,
    finished: matches.every((m) => ['FINISHED', 'WALKOVER', 'NOT_PLAYED'].includes(m.status)),
  }
}

/** Phase de poules d'une épreuve avec ses classements ; null s'il n'y a pas de poules. */
export async function loadPoolTables(tx: Prisma.TransactionClient, eventId: string) {
  const stage = await tx.stage.findFirst({
    where: { eventId, type: 'POOL' },
    include: { matches: true, event: { select: { matchFormat: true } } },
  })
  if (!stage) return null
  const layout = stage.layout as unknown as PoolsLayout
  const regs = await tx.registration.findMany({ where: { id: { in: layout.pools.flat() } } })
  const tables = poolTables(layout, regs, stage.matches, stage.event.matchFormat as MatchFormatCode)
  return {
    ...tables,
    /** Qualifiés dans l'ordre du classement, poule par poule ; une paire exclue n'est pas qualifiée. */
    qualified: tables.pools.map((p) =>
      p.standings
        .map((s) => s.team)
        .filter((t) => !tables.out.has(t))
        .slice(0, QUALIFIED_PER_POOL),
    ),
    /** Matchs joués par paire (abandons compris), pour la règle des 3 matchs. */
    played: stage.matches.reduce((n, m) => {
      if (m.status === 'FINISHED' || parseWalkover(m.walkoverReason)?.kind === 'RETIREMENT')
        for (const t of [m.teamAId, m.teamBId]) if (t) n.set(t, (n.get(t) ?? 0) + 1)
      return n
    }, new Map<string, number>()),
  }
}
