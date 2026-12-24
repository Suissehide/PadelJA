import type { DrawTemplate, Source } from './draws'

/**
 * Déroulé d'un tableau (pur, partagé par l'API et les tests générés) : qui joue chaque match selon les
 * résultats déjà connus, forfaits en cascade, puis rang de chaque paire.
 */
export type Walkover = {
  kind: 'WALKOVER' | 'RETIREMENT' | 'DISQUALIFIED'
  justified: boolean
  reason?: string | null
  /** Posé par le moteur (paire forfait), donc recalculé à chaque passage. */
  auto?: boolean
}
export type DrawRow = {
  status: string
  teamA: string | null
  teamB: string | null
  winner: string | null
  walkover: Walkover | null
  /** W.O. automatique annulé à la main : le forfait ne s'applique plus à ce match. */
  cancelled?: boolean
}
export type Forfeits = ReadonlyMap<string, { justified: boolean; reason?: string | null }>

/** Match tranché par le JAP : joué, W.O. saisi, ou non disputé alors que les deux paires étaient connues. */
export const isDecided = (m: DrawRow) =>
  m.status === 'FINISHED' ||
  (m.status === 'WALKOVER' && !m.walkover?.auto) ||
  (m.status === 'NOT_PLAYED' && !!m.teamA && !!m.teamB && !m.walkover?.auto)

/** Match réellement joué, même en partie (abandon). */
const wasPlayed = (m: DrawRow) => m.status === 'FINISHED' || m.walkover?.kind === 'RETIREMENT'

type Value = { team: string } | { bye: true } | { pending: true }

/**
 * État attendu de chaque match. Exempts franchis d'office ; une paire forfait (ou absente sans
 * justification à un tour précédent, guide 2027 p. 55) perd ses matchs suivants par W.O. automatique.
 * `conflict` : match déjà tranché dont une des paires changerait.
 */
export function resolveDraw(
  template: DrawTemplate,
  placement: readonly (string | null)[],
  rows: ReadonlyMap<string, DrawRow>,
  forfeits: Forfeits,
): { rows: Map<string, DrawRow>; conflict: string | null } {
  const next = new Map<string, DrawRow>()
  const results = new Map<string, { winner: Value; loser: Value }>()
  const out = new Map(forfeits)
  const resolve = (s: Source): Value => {
    if ('slot' in s) {
      const team = placement[s.slot]
      return team ? { team } : { bye: true }
    }
    const r = results.get('winnerOf' in s ? s.winnerOf : s.loserOf)
    if (!r) return { pending: true }
    return 'winnerOf' in s ? r.winner : r.loser
  }
  for (const m of template.matches) {
    const row = rows.get(m.id)
    if (!row) continue
    const a = resolve(m.a)
    const b = resolve(m.b)
    const teamA = 'team' in a ? a.team : null
    const teamB = 'team' in b ? b.team : null
    const same = row.teamA === teamA && row.teamB === teamB
    let now: DrawRow
    if (isDecided(row)) {
      if (!same) return { rows: next, conflict: m.id }
      now = row
    } else {
      const bye = ('bye' in a && !('pending' in b)) || ('bye' in b && !('pending' in a))
      const base = { ...row, teamA, teamB, winner: null, walkover: null }
      if (bye) now = { ...base, status: 'NOT_PLAYED', winner: teamA ?? teamB }
      else if (teamA && teamB && !row.cancelled && (out.has(teamA) || out.has(teamB))) {
        const both = out.has(teamA) && out.has(teamB)
        const f = out.get(out.has(teamA) ? teamA : teamB)
        now = {
          ...base,
          status: both ? 'NOT_PLAYED' : 'WALKOVER',
          winner: both ? null : out.has(teamA) ? teamB : teamA,
          walkover: {
            kind: 'WALKOVER',
            justified: f?.justified ?? false,
            reason: f?.reason ?? undefined,
            auto: true,
          },
        }
      } else
        now = {
          ...base,
          // Match appelé ou lancé : gardé tant que ses paires ne changent pas
          status:
            teamA && teamB
              ? same && (row.status === 'CALLED' || row.status === 'IN_PROGRESS')
                ? row.status
                : 'READY'
              : 'PENDING',
        }
    }
    next.set(m.id, now)
    const done = isDecided(now) || now.status === 'NOT_PLAYED' || now.status === 'WALKOVER'
    const loser = now.winner === teamA ? teamB : teamA
    const contested = !!teamA && !!teamB && !!now.winner
    results.set(m.id, {
      winner: done ? (now.winner ? { team: now.winner } : { bye: true }) : { pending: true },
      loser: done ? (contested && loser ? { team: loser } : { bye: true }) : { pending: true },
    })
    // Absence non justifiée : plus de match ensuite, sauf si le JAP annule le W.O. suivant
    if (contested && loser && !out.has(loser) && unjustified(now))
      out.set(loser, { justified: false, reason: now.walkover?.reason })
  }
  return { rows: next, conflict: null }
}

const unjustified = (m: DrawRow) =>
  m.status === 'WALKOVER' && m.walkover?.kind === 'WALKOVER' && !m.walkover.justified

/** Rangs qui resteront vides à cause des exempts : un exempt perd toujours, sa place est connue d'avance. */
function emptyPlaces(t: DrawTemplate, placement: readonly (string | null)[]) {
  const holes = new Set<number>()
  const real = new Map<string, { winner: boolean; loser: boolean }>()
  const isTeam = (s: Source) =>
    'slot' in s
      ? !!placement[s.slot]
      : 'winnerOf' in s
        ? !!real.get(s.winnerOf)?.winner
        : !!real.get(s.loserOf)?.loser
  for (const m of t.matches) {
    const a = isTeam(m.a)
    const b = isTeam(m.b)
    real.set(m.id, { winner: a || b, loser: a && b })
    if (m.winnerPlace !== undefined && !(a || b)) holes.add(m.winnerPlace)
    if (m.loserPlace !== undefined && !(a && b)) holes.add(m.loserPlace)
  }
  return holes
}

export type PlacesOptions = {
  /** Paires déclarées forfait (justification de chacune). */
  forfeits?: Forfeits
  /** Matchs joués avant ce tableau (poules), pour la règle des 3 matchs. */
  playedBefore?: ReadonlyMap<string, number>
  /** P1000 et plus : un match de classement non disputé n'est pas sanctionné (p. 56). */
  lenientClassification?: boolean
}

/**
 * Rang de chaque paire dès qu'il est fixé. En TMC : rangs distincts, resserrés de 1 à N quand il y a des
 * exempts. En élimination : rang de départ du groupe (3, 5, 9…).
 * - Match non disputé : les deux paires au rang le moins favorable qu'elles pouvaient atteindre.
 * - W.O. non justifié (p. 55-56) : dernier rang du tour précédent (rang 16 en quart de finale). En match
 *   de classement : dernier rang du tour avec 3 matchs joués, sinon dernier rang du tableau.
 */
export function drawPlaces(
  t: DrawTemplate,
  placement: readonly (string | null)[],
  rows: ReadonlyMap<string, DrawRow>,
  options: PlacesOptions = {},
): Map<string, number> {
  const tmc = t.format === 'TMC'
  const teams = placement.filter(Boolean).length
  const holes = tmc ? emptyPlaces(t, placement) : new Set<number>()
  const compact = (p: number) => p - [...holes].filter((h) => h < p).length
  const bounds = (section: string) => section.split('-').map(Number) as [number, number]
  const worstOf = (section: string) => {
    const [first, last] = bounds(section)
    let p = last
    while (p > first && holes.has(p)) p--
    return compact(p)
  }

  const places = new Map<string, number>()
  const played = new Map(options.playedBefore)
  /** Rang imposé à une paire absente, et nombre de places du tour où elle manquait. */
  const sanctions = new Map<string, number>()
  const rounds = new Map<string, number>()
  for (const m of t.matches) {
    const row = rows.get(m.id)
    if (!row) continue
    const { teamA, teamB, winner } = row
    if (!winner && !(row.status === 'NOT_PLAYED' && teamA && teamB)) continue
    const pair = [teamA, teamB].filter((x): x is string => !!x)
    if (winner) {
      const loser = pair.find((x) => x !== winner)
      if (m.winnerPlace !== undefined) places.set(winner, compact(m.winnerPlace))
      if (m.loserPlace !== undefined && loser) places.set(loser, compact(m.loserPlace))
    } else for (const x of pair) places.set(x, tmc ? worstOf(m.section) : (m.loserPlace ?? teams))

    if (wasPlayed(row))
      for (const x of pair) {
        played.set(x, (played.get(x) ?? 0) + 1)
        // Remise en jeu par le JAP après son absence : la sanction tombe
        sanctions.delete(x)
      }
    const absent = unjustified(row)
      ? pair.filter((x) => x !== winner)
      : row.status === 'NOT_PLAYED' && row.walkover?.auto
        ? pair.filter((x) => options.forfeits?.get(x)?.justified === false)
        : []
    for (const x of absent) {
      if (sanctions.has(x)) continue
      const [first, last] = bounds(m.section)
      rounds.set(x, last)
      if (first === 1) sanctions.set(x, Math.min(2 * last, teams))
      else if (!options.lenientClassification)
        sanctions.set(x, (played.get(x) ?? 0) >= 3 ? worstOf(m.section) : teams)
    }
  }

  if (!tmc) {
    // Groupe des perdants du tour précédent (quart : rangs 9 à 16) ; au premier tour, rien ne change
    for (const [x, size] of rounds) if (sanctions.has(x) && size < t.size) places.set(x, size + 1)
    return places
  }

  // La paire sanctionnée descend, celles qui la suivaient gagnent un rang
  const moves = [...sanctions].flatMap(([x, to]) => {
    const from = places.get(x)
    return from !== undefined && to > from ? [{ x, from, to }] : []
  })
  const moved = new Map(moves.map((mv) => [mv.x, mv.to]))
  return new Map(
    [...places].map(([x, p]) => [
      x,
      moved.get(x) ?? p - moves.filter((mv) => mv.from < p && p <= mv.to).length,
    ]),
  )
}
