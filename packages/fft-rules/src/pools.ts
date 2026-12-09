import { drawSize } from './draws'
import { rng, shuffle } from './seeding'

/** Nombre de poules pour n paires : poules de 4 et de 3 (une poule unique jusqu'à 5). */
export function poolCount(n: number): number {
  const p = Math.ceil(n / 4)
  return n < 3 * p ? Math.max(1, Math.floor(n / 3)) : p
}

/**
 * Ordre des matchs d'une poule, par tours de matchs simultanés (méthode du cercle) ; les têtes de
 * série se rencontrent au dernier tour. Poule de 4 : 1-4 et 2-3, 1-3 et 2-4, 1-2 et 3-4.
 * Indices 0 = tête de série. En poule de 3, une paire est au repos à chaque tour.
 */
export function poolRounds(n: number): [number, number][][] {
  const teams = Array.from({ length: n % 2 ? n + 1 : n }, (_, i) => i)
  const ghost = n % 2 ? n : -1
  const rounds: [number, number][][] = []
  const rot = teams.slice(1)
  for (let r = 0; r < teams.length - 1; r++) {
    const circle = [0, ...rot]
    const round: [number, number][] = []
    for (let i = 0; i < circle.length / 2; i++) {
      const a = circle[i] as number
      const b = circle[circle.length - 1 - i] as number
      if (a !== ghost && b !== ghost) round.push(a < b ? [a, b] : [b, a])
    }
    rounds.push(round.sort((x, y) => x[0] - y[0]))
    rot.unshift(rot.pop() as number)
  }
  // Têtes de série (0 et 1) au dernier tour
  return rounds.sort(
    (x, y) =>
      Number(x.some(([a, b]) => a === 0 && b === 1)) -
      Number(y.some(([a, b]) => a === 0 && b === 1)),
  )
}

// ---------- Classement de poule (guide FFT, chap. I) ----------

export type PoolResult<T> = {
  a: T
  b: T
  winner: T
  /** Sets joués, jeux de chaque paire ; un super jeu décisif compte comme un set de 1 jeu à 0. */
  sets: { a: number; b: number }[]
  outcome?: 'PLAYED' | 'WALKOVER' | 'DISQUALIFIED'
}
export type Standing<T> = {
  team: T
  rank: number
  points: number
  played: number
  won: number
  setDiff: number
  gameDiff: number
  /** Départage par tirage au sort utilisé pour cette paire. */
  drawn: boolean
}

// ponytail: score d'un W.O. compté 2 sets à 0, 12 jeux à 0 ; à confirmer par le JAP pilote
const WO_SETS = [
  { a: 6, b: 0 },
  { a: 6, b: 0 },
]

function tally<T>(team: T, results: PoolResult<T>[]) {
  let sets = 0
  let games = 0
  for (const r of results) {
    if (r.a !== team && r.b !== team) continue
    const mine = r.a === team ? 'a' : 'b'
    const theirs = mine === 'a' ? 'b' : 'a'
    const played =
      r.outcome === 'WALKOVER'
        ? WO_SETS.map((s) => (r.winner === r.a ? s : { a: s.b, b: s.a }))
        : r.sets
    for (const s of played) {
      sets += Math.sign(s[mine] - s[theirs])
      games += s[mine] - s[theirs]
    }
  }
  return { sets, games }
}

/**
 * Classement : 2 points par victoire, 1 par défaite, −1 par disqualification, −2 par W.O. Égalité :
 * différence de sets puis de jeux sur toute la poule, puis les mêmes critères sur les seules parties
 * entre paires à égalité, puis tirage au sort (graine enregistrée).
 */
export function poolStandings<T>(
  teams: readonly T[],
  results: readonly PoolResult<T>[],
  seed: string,
): Standing<T>[] {
  const draw = new Map(shuffle(teams, rng(`poule:${seed}`)).map((t, i) => [t, i]))
  const stats = new Map(
    teams.map((team) => {
      let points = 0
      let played = 0
      let won = 0
      for (const r of results) {
        if (r.a !== team && r.b !== team) continue
        played++
        if (r.winner === team) {
          won++
          points += 2
        } else points += r.outcome === 'WALKOVER' ? -2 : r.outcome === 'DISQUALIFIED' ? -1 : 1
      }
      return [team, { points, played, won, ...tally(team, [...results]) }]
    }),
  )
  const drawn = new Set<T>()
  type Criterion = (group: T[]) => Map<T, number>
  const all =
    (key: 'sets' | 'games'): Criterion =>
    (group) =>
      new Map(group.map((t) => [t, stats.get(t)?.[key] ?? 0]))
  const headToHead =
    (key: 'sets' | 'games'): Criterion =>
    (group) => {
      const between = results.filter((r) => group.includes(r.a) && group.includes(r.b))
      return new Map(group.map((t) => [t, tally(t, between)[key]]))
    }
  const criteria = [all('sets'), all('games'), headToHead('sets'), headToHead('games')]

  const rankGroup = (group: T[], depth: number): T[] => {
    if (group.length < 2) return group
    const criterion = criteria[depth]
    if (!criterion) {
      // Rien joué : on garde l'ordre d'entrée, pas de tirage
      if (group.every((t) => stats.get(t)?.played === 0)) return group
      for (const t of group) drawn.add(t)
      return [...group].sort((x, y) => (draw.get(x) ?? 0) - (draw.get(y) ?? 0))
    }
    const values = criterion(group)
    const levels = [...new Set(values.values())].sort((x, y) => y - x)
    return levels.flatMap((v) =>
      rankGroup(
        group.filter((t) => values.get(t) === v),
        depth + 1,
      ),
    )
  }
  const byPoints = [...new Set(teams.map((t) => stats.get(t)?.points ?? 0))].sort((x, y) => y - x)
  const ordered = byPoints.flatMap((p) =>
    rankGroup(
      teams.filter((t) => stats.get(t)?.points === p),
      0,
    ),
  )
  return ordered.map((team, i) => {
    const s = stats.get(team) as {
      points: number
      played: number
      won: number
      sets: number
      games: number
    }
    return {
      team,
      rank: i + 1,
      points: s.points,
      played: s.played,
      won: s.won,
      setDiff: s.sets,
      gameDiff: s.games,
      drawn: drawn.has(team),
    }
  })
}

/**
 * Sortie de poules vers le tableau final : les 1ers en têtes de série (ordre des poules), puis les
 * 2es, etc. ; un 2e n'est jamais dans la même moitié de tableau que le 1er de sa poule.
 * `standings[p]` = paires de la poule p dans l'ordre du classement. Renvoie le placement (null = exempt).
 */
export function poolsToBracket<T>(
  standings: readonly (readonly T[])[],
  perPool: number,
): (T | null)[] {
  const size = drawSize(standings.length * perPool)
  const out: (T | null)[] = Array(size).fill(null)
  const half = (slot: number) => (slot < size / 2 ? 0 : 1)
  const firstsHalf = new Map<number, number>()
  // Places des têtes de série dans l'ordre 1, 2, 3… (bas, haut, puis bords des sections)
  const seedSlots: number[] = [size - 1, 0]
  for (let s = size / 2; s >= 2; s /= 2)
    for (let a = 0; a < size; a += s)
      for (const slot of [a + s - 1, a]) if (!seedSlots.includes(slot)) seedSlots.push(slot)
  for (let r = 0; r < perPool; r++) {
    const pools = standings.map((_, p) => p)
    // Rangs pairs en ordre inverse (serpentin) pour éloigner les poules
    for (const p of r % 2 ? pools.reverse() : pools) {
      const team = standings[p]?.[r]
      if (team === undefined) continue
      const free = seedSlots.filter((slot) => out[slot] === null)
      const slot =
        (r > 0 ? free.find((s) => half(s) !== firstsHalf.get(p)) : undefined) ?? (free[0] as number)
      out[slot] = team
      if (r === 0) firstsHalf.set(p, half(slot))
    }
  }
  return out
}
