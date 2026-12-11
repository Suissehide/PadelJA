import type { PoolsView } from '@padelja/shared'

type Pool = PoolsView['pools'][number]

/** Score d'une rencontre de poule vu par la paire de la ligne (« 6-4 6-3 »), pour la grille croisée. */
export function crossScore(pool: Pool, row: string, col: string) {
  const m = pool.matches.find(
    (x) => (x.teamAId === row && x.teamBId === col) || (x.teamAId === col && x.teamBId === row),
  )
  if (!m?.score?.length) return null
  return m.score.map((s) => (m.teamAId === row ? `${s.a}-${s.b}` : `${s.b}-${s.a}`)).join(' ')
}
