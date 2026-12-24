import { drawSize } from './draws'
import { forfeitSets } from './score'
import { potSlots, rng, shuffle } from './seeding'
import type { AnyMatchFormat } from './types'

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
  /** null : aucune des deux paires n'était là (deux défaites par W.O.). */
  winner: T | null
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

export type PoolOptions<T> = {
  /** Format de match : fixe le score forfaitaire d'un W.O. (6-0 6-0 par défaut). */
  format?: AnyMatchFormat
  /**
   * Paires absentes sans justification (guide 2027, p. 55) : dernières de la poule, score forfaitaire sur
   * toutes leurs parties, jouées ou non.
   */
  out?: ReadonlySet<T>
}

type Counted<T> = {
  a: T
  b: T
  winner: T | null
  lossPoints: number
  sets: { a: number; b: number }[]
}

function tally<T>(team: T, results: readonly Counted<T>[]) {
  let sets = 0
  let games = 0
  for (const r of results) {
    if (r.a !== team && r.b !== team) continue
    const mine = r.a === team ? 'a' : 'b'
    const theirs = mine === 'a' ? 'b' : 'a'
    for (const s of r.sets) {
      sets += Math.sign(s[mine] - s[theirs])
      games += s[mine] - s[theirs]
    }
  }
  return { sets, games }
}

/**
 * Classement (guide 2027, p. 43) : 2 points par victoire, 1 par défaite, −1 par disqualification, −2 par
 * W.O. Égalité : différence de sets puis de jeux sur toute la poule, puis les mêmes critères sur les
 * seules parties entre paires à égalité, puis tirage au sort (graine enregistrée).
 */
export function poolStandings<T>(
  teams: readonly T[],
  results: readonly PoolResult<T>[],
  seed: string,
  { format = 'B2', out = new Set<T>() }: PoolOptions<T> = {},
): Standing<T>[] {
  const draw = new Map(shuffle(teams, rng(`poule:${seed}`)).map((t, i) => [t, i]))
  const forfeit = forfeitSets(format)
  const counted = results.map((r): Counted<T> => {
    const absent = out.has(r.a) || out.has(r.b)
    const winner = !absent ? r.winner : out.has(r.a) ? (out.has(r.b) ? null : r.b) : r.a
    const outcome = absent || winner === null ? 'WALKOVER' : (r.outcome ?? 'PLAYED')
    return {
      a: r.a,
      b: r.b,
      winner,
      lossPoints: outcome === 'WALKOVER' ? -2 : outcome === 'DISQUALIFIED' ? -1 : 1,
      sets:
        winner === null
          ? []
          : outcome === 'WALKOVER' || (outcome === 'DISQUALIFIED' && !r.sets.length)
            ? forfeit.map((s) => (winner === r.a ? s : { a: s.b, b: s.a }))
            : r.sets,
    }
  })
  const stats = new Map(
    teams.map((team) => {
      const mine = counted.filter((r) => r.a === team || r.b === team)
      const won = mine.filter((r) => r.winner === team).length
      const points = mine.reduce((n, r) => n + (r.winner === team ? 2 : r.lossPoints), 0)
      return [team, { points, played: mine.length, won, ...tally(team, counted) }]
    }),
  )
  const drawn = new Set<T>()
  type Criterion = (group: T[]) => Map<T, number>
  const all =
    (key: 'points' | 'sets' | 'games'): Criterion =>
    (group) =>
      new Map(group.map((t) => [t, stats.get(t)?.[key] ?? 0]))
  const headToHead =
    (key: 'sets' | 'games'): Criterion =>
    (group) => {
      const between = counted.filter((r) => group.includes(r.a) && group.includes(r.b))
      return new Map(group.map((t) => [t, tally(t, between)[key]]))
    }
  const criteria: Criterion[] = [
    (group) => new Map(group.map((t) => [t, out.has(t) ? 0 : 1])),
    all('points'),
    all('sets'),
    all('games'),
    headToHead('sets'),
    headToHead('games'),
  ]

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
  return rankGroup([...teams], 0).map((team, i) => {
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
 * Sortie de poules vers le tableau final : les 1ers en têtes de série (ordre des poules), puis les 2es,
 * etc. Placement par chapeau (1er de la poule A en bas, B en haut, les autres tirés au sort), exempts
 * face aux mieux classées, et un 2e jamais dans la même moitié que le 1er de sa poule.
 * `standings[p]` = paires de la poule p dans l'ordre du classement. Renvoie le placement (null = exempt).
 */
export function poolsToBracket<T>(
  standings: readonly (readonly T[])[],
  perPool: number,
  seed = 'poules',
): (T | null)[] {
  const entrants: { team: T; pool: number; rank: number }[] = []
  for (let rank = 0; rank < perPool; rank++) {
    const pools = standings.map((_, p) => p)
    // Rangs pairs en ordre inverse (serpentin) pour éloigner les poules
    for (const pool of rank % 2 ? pools.reverse() : pools) {
      const team = standings[pool]?.[rank]
      if (team !== undefined) entrants.push({ team, pool, rank })
    }
  }
  const size = drawSize(entrants.length)
  const half = (slot: number) => (slot < size / 2 ? 0 : 1)

  const attempt = (random: () => number) => {
    const slots: (number | null)[] = Array(size).fill(null)
    const placedAt = new Map<number, number>()
    const mateHalf = (i: number) => {
      const e = entrants[i]
      const mate = entrants.findIndex((x) => x.pool === e?.pool && x.rank + e.rank === 1 && x !== e)
      const at = placedAt.get(mate)
      return at === undefined ? null : half(at)
    }
    let next = 0
    potSlots(size).forEach((pot, level) => {
      const ids = entrants.map((_, i) => i).slice(next, next + pot.length)
      let free = level === 0 ? [size - 1, 0] : shuffle(pot, random)
      const byes = free.length - ids.length
      if (byes > 0) {
        const facing = (s: number) => slots[s ^ 1] ?? Number.POSITIVE_INFINITY
        const kept = new Set([...free].sort((x, y) => facing(x) - facing(y)).slice(byes))
        free = free.filter((s) => kept.has(s))
      }
      // Les paires dont la moitié est imposée d'abord
      const order =
        level === 0
          ? ids
          : [...ids].sort((x, y) => Number(mateHalf(y) !== null) - Number(mateHalf(x) !== null))
      for (const i of order) {
        const avoid = mateHalf(i)
        const at = Math.max(
          0,
          free.findIndex((s) => avoid === null || half(s) !== avoid),
        )
        const [slot] = free.splice(at, 1)
        slots[slot as number] = i
        placedAt.set(i, slot as number)
      }
      next += ids.length
    })
    const poolAt = (slot: number) => {
      const i = slots[slot]
      return i === null || i === undefined ? null : (entrants[i]?.pool ?? null)
    }
    let clashes = 0
    entrants.forEach((e, i) => {
      if (e.rank === 1 && mateHalf(i) === half(placedAt.get(i) as number)) clashes += size
    })
    for (let s = 0; s < size; s += 2)
      if (poolAt(s) !== null && poolAt(s) === poolAt(s + 1)) clashes++
    return { slots, clashes }
  }

  // Tirages successifs, reproductibles, jusqu'à respecter la séparation (le meilleur sinon)
  let best = attempt(rng(`sortie:${seed}`))
  for (let k = 1; best.clashes && k < 200; k++) {
    const other = attempt(rng(`sortie:${seed}:${k}`))
    if (other.clashes < best.clashes) best = other
  }
  return best.slots.map((i) => (i === null ? null : (entrants[i]?.team ?? null)))
}
