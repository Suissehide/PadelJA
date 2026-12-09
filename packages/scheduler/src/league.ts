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
  gamesWon: number
}

/**
 * Barèmes (PJA-115) : CLASSIC victoire 3, défaite jouée 1, forfait 0 ; WIN victoire 1 ;
 * BONUS comme CLASSIC + 1 pour une victoire sans set perdu ; SETS 1 point par set gagné.
 */
export type LeagueScoring = 'CLASSIC' | 'WIN' | 'BONUS' | 'SETS'

/** Nombre de journées d'un aller simple (1) ou d'un aller-retour (2). */
export const leagueWeeks = (teams: number, rounds: 1 | 2) =>
  (teams % 2 ? teams : teams - 1) * rounds

/** Date de chaque journée : une par semaine depuis le départ, en sautant les semaines de trêve. */
export function leagueDates(startsOn: string, weeks: number, breaks: readonly string[] = []) {
  const skip = new Set(breaks)
  const out: string[] = []
  const d = new Date(`${startsOn}T12:00:00Z`)
  while (out.length < weeks) {
    const day = d.toISOString().slice(0, 10)
    if (!skip.has(day)) out.push(day)
    d.setUTCDate(d.getUTCDate() + 7)
  }
  return out
}

/**
 * Retrait d'une équipe en cours de saison : avant la moitié de ses matchs, ses résultats sont annulés
 * (matchs retirés) ; ensuite, ses matchs restants sont perdus par forfait.
 */
export function applyWithdrawals<M extends LeagueMatch>(
  matches: M[],
  withdrawn: readonly string[],
): M[] {
  let out = matches
  for (const id of withdrawn) {
    const mine = out.filter((m) => m.a === id || m.b === id)
    const played = mine.filter((m) => m.sets?.length || m.forfeit).length
    out =
      played < mine.length / 2
        ? out.filter((m) => m.a !== id && m.b !== id)
        : out.map((m) =>
            (m.a === id || m.b === id) && !m.sets?.length && !m.forfeit ? { ...m, forfeit: id } : m,
          )
  }
  return out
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
 * puis différence de sets, puis différence de jeux, puis jeux gagnés, puis ordre d'inscription.
 */
export function leagueStandings(
  teams: string[],
  matches: LeagueMatch[],
  scoring: LeagueScoring = 'CLASSIC',
): LeagueStanding[] {
  const s = new Map(
    teams.map((id) => [
      id,
      { id, played: 0, wins: 0, losses: 0, points: 0, setDiff: 0, gameDiff: 0, gamesWon: 0 },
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
    a.gamesWon += r.gamesA
    b.gamesWon += r.gamesB
    const [w, l] = r.winner === m.a ? [a, b] : [b, a]
    w.wins++
    l.losses++
    const lostSets = r.winner === m.a ? r.setsB : r.setsA
    if (scoring === 'SETS') {
      a.points += r.setsA
      b.points += r.setsB
    } else if (scoring === 'WIN') w.points += 1
    else {
      w.points += 3 + (scoring === 'BONUS' && lostSets === 0 && !m.forfeit ? 1 : 0)
      if (m.forfeit !== l.id) l.points += 1
    }
  }
  const order = new Map(teams.map((id, i) => [id, i]))
  const rows = [...s.values()]
  // Points de confrontation directe entre équipes à égalité de points
  const h2h = (id: string, tied: Set<string>) =>
    done
      .filter(({ m }) => tied.has(m.a) && tied.has(m.b))
      .reduce((t, { r }) => t + (r.winner === id ? 1 : 0), 0)
  const tiedWith = (p: number) => new Set(rows.filter((x) => x.points === p).map((x) => x.id))
  return rows.sort((x, y) => {
    if (y.points !== x.points) return y.points - x.points
    const tied = tiedWith(x.points)
    return (
      h2h(y.id, tied) - h2h(x.id, tied) ||
      y.setDiff - x.setDiff ||
      y.gameDiff - x.gameDiff ||
      y.gamesWon - x.gamesWon ||
      (order.get(x.id) ?? 0) - (order.get(y.id) ?? 0)
    )
  })
}
