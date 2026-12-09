/** Résultat d'un joueur à une étape : sa place (rang partagé : place la meilleure). */
export type StageResult = { group: string; player: string; name: string; place: number }

/**
 * Classement individuel d'un circuit (PJA-98) : chaque joueur marque les points de sa place à chaque
 * étape, quel que soit son partenaire ; au-delà du barème, les points de participation.
 * Départage : points, puis nombre d'étapes jouées, puis nom.
 */
export function circuitStandings(
  stages: StageResult[][],
  scale: readonly number[],
  participation: number,
  qualifiers: number,
) {
  const groups = new Map<string, Map<string, { name: string; points: number; stages: number }>>()
  for (const stage of stages)
    for (const r of stage) {
      const g = groups.get(r.group) ?? new Map()
      groups.set(r.group, g)
      const row = g.get(r.player) ?? { name: r.name, points: 0, stages: 0 }
      row.points += scale[r.place - 1] ?? participation
      row.stages += 1
      g.set(r.player, row)
    }
  return [...groups].map(([label, g]) => {
    const rows = [...g.values()].sort(
      (a, b) => b.points - a.points || b.stages - a.stages || a.name.localeCompare(b.name),
    )
    return {
      label,
      rows: rows.map((r) => {
        // ex aequo : même rang que le précédent à points égaux
        const rank = rows.findIndex((x) => x.points === r.points) + 1
        return { rank, ...r, qualified: rank <= qualifiers }
      }),
    }
  })
}
