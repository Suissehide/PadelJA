import { circlePairs } from './animation'

/**
 * Ligues du club (PJA-75) : calendrier toutes rondes réparti en journées et classement avec départage.
 * Points : victoire 3, défaite 1 (match joué), forfait 0.
 */
export interface LeagueSet {
  a: number
  b: number
}
export interface LeagueMatch {
  id: string
  week: number
  a: string
  b: string
  /** Jeux par set ; null tant que le résultat n'est pas confirmé. */
  sets: LeagueSet[] | null
  /** Équipe forfait, le cas échéant (l'autre gagne 2 sets à 0, 6-0 6-0). */
  forfeit?: string | null
}
export interface LeagueStanding {
  id: string
  played: number
  wins: number
  losses: number
  points: number
  setDiff: number
  gameDiff: number
}

/** Calendrier : une rencontre par équipe et par journée (méthode du cercle), sur `weeks` journées (aller puis retour au besoin). */
export function leagueSchedule(teams: string[], weeks: number): Omit<LeagueMatch, 'sets'>[] {
  const out: Omit<LeagueMatch, 'sets'>[] = []
  const perCycle = teams.length % 2 ? teams.length : teams.length - 1
  for (let w = 0; w < weeks; w++)
    for (const [x, y] of circlePairs(teams, w)) {
      const swap = Math.floor(w / perCycle) % 2 === 1
      out.push({ id: `w${w + 1}-${out.length + 1}`, week: w + 1, a: swap ? y : x, b: swap ? x : y })
    }
  return out
}

const result = (m: LeagueMatch) => {
  const sets = m.forfeit
    ? m.forfeit === m.a
      ? [
          { a: 0, b: 6 },
          { a: 0, b: 6 },
        ]
      : [
          { a: 6, b: 0 },
          { a: 6, b: 0 },
        ]
    : m.sets
  if (!sets?.length) return null
  const setsA = sets.filter((s) => s.a > s.b).length
  const setsB = sets.filter((s) => s.b > s.a).length
  const gamesA = sets.reduce((t, s) => t + s.a, 0)
  const gamesB = sets.reduce((t, s) => t + s.b, 0)
  return {
    setsA,
    setsB,
    gamesA,
    gamesB,
    winner: setsA > setsB ? m.a : setsB > setsA ? m.b : gamesA >= gamesB ? m.a : m.b,
  }
}

/**
 * Classement : points, puis confrontation directe (entre équipes à égalité de points, sur leurs seuls matchs),
 * puis différence de sets, puis différence de jeux, puis ordre d'inscription.
 */
export function leagueStandings(teams: string[], matches: LeagueMatch[]): LeagueStanding[] {
  const s = new Map(
    teams.map((id) => [
      id,
      { id, played: 0, wins: 0, losses: 0, points: 0, setDiff: 0, gameDiff: 0 },
    ]),
  )
  const done = matches.map((m) => ({ m, r: result(m) })).filter((x) => x.r !== null) as {
    m: LeagueMatch
    r: NonNullable<ReturnType<typeof result>>
  }[]
  for (const { m, r } of done) {
    const a = s.get(m.a)
    const b = s.get(m.b)
    if (!a || !b) continue
    a.played++
    b.played++
    a.setDiff += r.setsA - r.setsB
    b.setDiff += r.setsB - r.setsA
    a.gameDiff += r.gamesA - r.gamesB
    b.gameDiff += r.gamesB - r.gamesA
    const [w, l] = r.winner === m.a ? [a, b] : [b, a]
    w.wins++
    w.points += 3
    l.losses++
    if (m.forfeit !== l.id) l.points += 1
  }
  const order = new Map(teams.map((id, i) => [id, i]))
  const rows = [...s.values()]
  // Points de confrontation directe entre équipes à égalité de points
  const h2h = (id: string, tied: Set<string>) =>
    done
      .filter(({ m }) => tied.has(m.a) && tied.has(m.b))
      .reduce((t, { r }) => t + (r.winner === id ? 3 : 0), 0)
  const tiedWith = (p: number) => new Set(rows.filter((x) => x.points === p).map((x) => x.id))
  return rows.sort((x, y) => {
    if (y.points !== x.points) return y.points - x.points
    const tied = tiedWith(x.points)
    return (
      h2h(y.id, tied) - h2h(x.id, tied) ||
      y.setDiff - x.setDiff ||
      y.gameDiff - x.gameDiff ||
      (order.get(x.id) ?? 0) - (order.get(y.id) ?? 0)
    )
  })
}
