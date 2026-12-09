/**
 * Formats d'animation (PJA-74) : americano, mexicano, mix, montante-descendante.
 * Une « unité » est un joueur (mode individuel, 4 par piste) ou une équipe fixe (mode équipes, 2 par piste).
 */
export type AnimationFormat = 'AMERICANO' | 'MEXICANO' | 'MIX' | 'MONTANTE'
export interface AnimationMatch {
  court: number
  a: string[]
  b: string[]
  scoreA: number | null
  scoreB: number | null
}
export interface AnimationRound {
  matches: AnimationMatch[]
  bye: string[]
}
export interface AnimationSetup {
  format: AnimationFormat
  /** Joueurs (individuel) ou équipes (mode équipes), dans l'ordre d'inscription. */
  units: string[]
  teams: boolean
  courts: number
  /** MIX : nombre de rounds en rotation avant les appariements par score. */
  mixRounds?: number
}

export interface Standing {
  id: string
  points: number
  played: number
  wins: number
}

/** Classement : points marqués, puis victoires, puis ordre d'inscription. */
export function standings(units: string[], rounds: AnimationRound[]): Standing[] {
  const s = new Map(units.map((id) => [id, { id, points: 0, played: 0, wins: 0 }]))
  for (const r of rounds)
    for (const m of r.matches) {
      if (m.scoreA === null || m.scoreB === null) continue
      for (const [side, own, other] of [
        [m.a, m.scoreA, m.scoreB],
        [m.b, m.scoreB, m.scoreA],
      ] as const)
        for (const id of side) {
          const x = s.get(id)
          if (!x) continue
          x.points += own
          x.played++
          if (own > other) x.wins++
        }
    }
  const order = new Map(units.map((id, i) => [id, i]))
  return [...s.values()].sort(
    (x, y) =>
      y.points - x.points || y.wins - x.wins || (order.get(x.id) ?? 0) - (order.get(y.id) ?? 0),
  )
}

/** Méthode du cercle : round r d'un tournoi toutes rondes (n pair), chaque paire n'apparaît qu'une fois sur n-1 rounds. */
export function circlePairs(ids: string[], r: number): [string, string][] {
  const list = ids.length % 2 ? [...ids, ''] : [...ids]
  const n = list.length
  const k = r % (n - 1)
  const rest = list.slice(1)
  const rot = [...rest.slice(rest.length - k), ...rest.slice(0, rest.length - k)]
  const seq = [list[0] as string, ...rot]
  const pairs: [string, string][] = []
  for (let i = 0; i < n / 2; i++) pairs.push([seq[i] as string, seq[n - 1 - i] as string])
  return pairs.filter(([x, y]) => x && y)
}

/** Les unités qui jouent ce round : ceux qui ont le moins joué, les autres sont au repos (rotation équitable). */
function pickPlaying(units: string[], rounds: AnimationRound[], slots: number) {
  const played = new Map(units.map((u) => [u, 0]))
  for (const r of rounds)
    for (const m of r.matches)
      for (const id of [...m.a, ...m.b]) played.set(id, (played.get(id) ?? 0) + 1)
  if (units.length <= slots) return { playing: units, bye: [] as string[] }
  const order = [...units].sort(
    (x, y) => (played.get(x) ?? 0) - (played.get(y) ?? 0) || units.indexOf(y) - units.indexOf(x),
  )
  const playing = new Set(order.slice(0, slots))
  return { playing: units.filter((u) => playing.has(u)), bye: units.filter((u) => !playing.has(u)) }
}

const toMatches = (sides: string[][], perSide: number): AnimationMatch[] => {
  const out: AnimationMatch[] = []
  for (let i = 0; i + 1 < sides.length; i += 2)
    out.push({
      court: out.length + 1,
      a: sides[i] as string[],
      b: sides[i + 1] as string[],
      scoreA: null,
      scoreB: null,
    })
  return out.filter((m) => m.a.length === perSide && m.b.length === perSide)
}

function americano(setup: AnimationSetup, rounds: AnimationRound[]): AnimationRound {
  const r = rounds.length
  if (setup.teams) {
    // Équipes fixes : toutes rondes entre équipes, pistes limitées
    const pairs = circlePairs(setup.units, r).slice(0, setup.courts)
    const used = new Set(pairs.flat())
    return {
      matches: pairs.map(([x, y], i) => ({
        court: i + 1,
        a: [x],
        b: [y],
        scoreA: null,
        scoreB: null,
      })),
      bye: setup.units.filter((u) => !used.has(u)),
    }
  }
  // Individuel : partenaires tirés de la méthode du cercle sur tous les joueurs (jamais deux fois le même
  // partenaire tant que r < n-1) ; les paires sont réparties sur les pistes, les paires en trop se reposent.
  const pairs = circlePairs(setup.units, r)
  const capacity = setup.courts * 2
  // Repos équitable : jouent les paires dont les joueurs ont le moins joué
  const played = new Map<string, number>()
  for (const x of rounds)
    for (const m of x.matches)
      for (const id of [...m.a, ...m.b]) played.set(id, (played.get(id) ?? 0) + 1)
  const load = (p: [string, string]) => (played.get(p[0]) ?? 0) + (played.get(p[1]) ?? 0)
  const count = Math.min(capacity, pairs.length - (pairs.length % 2))
  const chosen = new Set([...pairs].sort((x, y) => load(x) - load(y)).slice(0, count))
  const playing = pairs.filter((p) => chosen.has(p))
  const used = new Set(playing.flat())
  // Adversaires : paire i contre paire i + moitié, pour varier les rencontres d'un round à l'autre
  const half = playing.length / 2
  const sides: string[][] = []
  for (let i = 0; i < half; i++) sides.push(playing[i] as string[], playing[i + half] as string[])
  return { matches: toMatches(sides, 2), bye: setup.units.filter((u) => !used.has(u)) }
}

function mexicano(setup: AnimationSetup, rounds: AnimationRound[]): AnimationRound {
  const per = setup.teams ? 2 : 4
  const ranked = standings(setup.units, rounds).map((s) => s.id)
  const { playing, bye } = pickPlaying(
    ranked,
    rounds,
    setup.courts * per - (Math.min(ranked.length, setup.courts * per) % per),
  )
  const sorted = ranked.filter((id) => playing.includes(id))
  const sides: string[][] = []
  for (let i = 0; i + per <= sorted.length; i += per) {
    const g = sorted.slice(i, i + per)
    // Groupes de niveau : 1er + 4e contre 2e + 3e ; en équipes, 1re contre 2e
    if (setup.teams) sides.push([g[0] as string], [g[1] as string])
    else sides.push([g[0] as string, g[3] as string], [g[1] as string, g[2] as string])
  }
  return { matches: toMatches(sides, per / 2), bye }
}

/** Montante-descendante : les gagnants montent d'une piste, les perdants descendent ; en individuel, les partenaires sont séparés. */
function montante(setup: AnimationSetup, rounds: AnimationRound[]): AnimationRound {
  const per = setup.teams ? 2 : 4
  const last = rounds.at(-1)
  if (!last || last.matches.some((m) => m.scoreA === null || m.scoreB === null)) {
    if (last) throw new Error('ROUND_NOT_FINISHED')
    // Premier round : ordre d'inscription, piste 1 en haut
    const { playing, bye } = pickPlaying(
      setup.units,
      [],
      setup.courts * per - (Math.min(setup.units.length, setup.courts * per) % per),
    )
    const sides: string[][] = []
    for (let i = 0; i + per <= playing.length; i += per) {
      const g = playing.slice(i, i + per)
      if (setup.teams) sides.push([g[0] as string], [g[1] as string])
      else sides.push([g[0] as string, g[1] as string], [g[2] as string, g[3] as string])
    }
    return { matches: toMatches(sides, per / 2), bye }
  }
  const courts = [...last.matches].sort((x, y) => x.court - y.court)
  const winners = courts.map((m) => ((m.scoreA ?? 0) >= (m.scoreB ?? 0) ? m.a : m.b))
  const losers = courts.map((m) => ((m.scoreA ?? 0) >= (m.scoreB ?? 0) ? m.b : m.a))
  const groups: string[][][] = courts.map(() => [])
  courts.forEach((_, i) => {
    groups[Math.max(0, i - 1)]?.push(winners[i] as string[])
    groups[Math.min(courts.length - 1, i + 1)]?.push(losers[i] as string[])
  })
  const matches = groups.map((g, i): AnimationMatch => {
    const [p, q] = g as [string[], string[]]
    // Individuel : un joueur de chaque paire arrivante ensemble, pour changer de partenaire
    const a = setup.teams ? p : [p[0] as string, q[0] as string]
    const b = setup.teams ? q : [p[1] as string, q[1] as string]
    return { court: i + 1, a, b, scoreA: null, scoreB: null }
  })
  return { matches, bye: last.bye }
}

/** Round suivant d'une animation, à partir des rounds déjà joués. */
export function nextRound(setup: AnimationSetup, rounds: AnimationRound[]): AnimationRound {
  const per = setup.teams ? 2 : 4
  if (setup.units.length < per) throw new Error('NOT_ENOUGH_PLAYERS')
  switch (setup.format) {
    case 'AMERICANO':
      return americano(setup, rounds)
    case 'MEXICANO':
      return mexicano(setup, rounds)
    case 'MIX':
      return rounds.length < (setup.mixRounds ?? 3)
        ? americano(setup, rounds)
        : mexicano(setup, rounds)
    case 'MONTANTE':
      return montante(setup, rounds)
  }
}
