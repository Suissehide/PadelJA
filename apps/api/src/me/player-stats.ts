import type { MyStats } from '@padelja/shared'

type P = { licence: string; name: string }
/** Match terminé vu du joueur : sets dans l'ordre (moi, adversaires). */
export type PlayedMatch = {
  at: number
  partners: P[]
  opponents: P[]
  sets: { mine: number; theirs: number }[]
  won: boolean
}

/** Statistiques de jeu (PJA-109), uniquement sur les matchs joués dans Padel JA. */
export function playerStats(list: PlayedMatch[]): Omit<MyStats, 'palmares'> {
  const ms = [...list].sort((a, b) => a.at - b.at)
  const sets = { won: 0, lost: 0 }
  const games = { won: 0, lost: 0 }
  const partners = new Map<string, MyStats['partners'][number]>()
  const opponents = new Map<string, MyStats['opponents'][number]>()
  const pairs = new Map<string, { name: string; played: number; lost: number }>()
  let streak = 0
  let bestStreak = 0
  const add = (map: Map<string, MyStats['partners'][number]>, p: P, won: boolean) => {
    const v = map.get(p.licence) ?? { licence: p.licence, name: p.name, played: 0, won: 0 }
    v.played++
    if (won) v.won++
    map.set(p.licence, v)
  }
  for (const m of ms) {
    for (const s of m.sets) {
      games.won += s.mine
      games.lost += s.theirs
      if (s.mine > s.theirs) sets.won++
      else if (s.theirs > s.mine) sets.lost++
    }
    streak = m.won ? Math.max(streak, 0) + 1 : Math.min(streak, 0) - 1
    bestStreak = Math.max(bestStreak, streak)
    for (const p of m.partners) add(partners, p, m.won)
    for (const p of m.opponents) add(opponents, p, m.won)
    const key = m.opponents
      .map((p) => p.licence)
      .sort()
      .join('|')
    const pair = pairs.get(key) ?? {
      name: m.opponents.map((p) => p.name).join(' / '),
      played: 0,
      lost: 0,
    }
    pair.played++
    if (!m.won) pair.lost++
    pairs.set(key, pair)
  }
  const won = ms.filter((m) => m.won).length
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name)
  const best = [...partners.values()]
    .filter((p) => p.played >= 2)
    .sort((a, b) => b.won / b.played - a.won / a.played || b.played - a.played)[0]
  const toughest = [...pairs.values()]
    .filter((p) => p.lost > 0)
    .sort((a, b) => b.lost - a.lost || a.played - b.played)[0]
  return {
    matches: { won, lost: ms.length - won },
    sets,
    games,
    streak,
    bestStreak,
    form: ms
      .slice(-5)
      .reverse()
      .map((m) => (m.won ? 'V' : 'D')),
    partners: [...partners.values()].sort((a, b) => b.played - a.played || byName(a, b)),
    opponents: [...opponents.values()].sort(byName),
    bestPartner: best?.name ?? null,
    toughest: toughest ?? null,
  }
}
