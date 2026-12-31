type Placed = { round: number; order: number; section: string }

/**
 * Arbres d'un tableau : le tableau principal d'abord, puis un arbre par série de classement (3-4, 5-8…).
 * Chaque arbre est une suite de tours ; le match k d'un tour reçoit les vainqueurs des matchs 2k et 2k + 1
 * du tour précédent. Une série garde sa première place d'un tour à l'autre (5-8 puis 5-6) : c'est sa clé.
 */
export function drawTrees<M extends Placed>(matches: readonly M[]): M[][][] {
  const trees = new Map<number, Map<number, M[]>>()
  for (const m of matches) {
    const first = Number.parseInt(m.section, 10)
    const rounds = trees.get(first) ?? new Map<number, M[]>()
    trees.set(first, rounds)
    rounds.set(m.round, [...(rounds.get(m.round) ?? []), m])
  }
  return [...trees]
    .sort(([a], [b]) => a - b)
    .map(([, rounds]) =>
      [...rounds]
        .sort(([a], [b]) => a - b)
        .map(([, list]) => list.sort((a, b) => a.order - b.order)),
    )
}
