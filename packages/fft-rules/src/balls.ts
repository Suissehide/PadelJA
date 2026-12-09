/**
 * Balles neuves (PJA-93), d'après le cahier des charges des tournois seniors (guide FFT, chapitre III,
 * MAJ février 2026). Une « boîte » = 3 balles neuves.
 * - P25, P50 : 3 balles par piste (on compte une boîte par piste et par jour), classement non obligatoire.
 * - P100, P250 : 3 par piste et 3 par match à partir des demi-finales ; match pour la 3e place obligatoire.
 * - P500 : 3 par match ; classement obligatoire pour les perdants dès les quarts.
 * - P1000 et plus : 3 par match (le changement au 3e set des matchs A1 en P1500 / P2000 se compte à la main).
 */
// ponytail: « par piste » lu comme une boîte par piste et par jour ; à confirmer avec le JAP pilote (PJA-32)
export type BallMatch = {
  /** Places en jeu du match de tableau (« 1-4 » = demi-finale), null pour un match de poule. */
  section: string | null
}

export function ballRule(category: string) {
  const level = Number(category.replace(/\D/g, '')) || 0
  return {
    perCourtPerDay: level < 500,
    /** Le match demande une boîte neuve. */
    perMatch: (m: BallMatch) => {
      if (level < 100) return false
      if (!m.section) return level >= 500
      const [a = 0, b = 0] = m.section.split('-').map(Number)
      if (level >= 1000) return true
      if (level >= 500) return a === 1 || a <= 8
      return (a === 1 && b <= 4) || m.section === '3-4'
    },
  }
}

/** Boîtes à prévoir pour une épreuve : pistes × jours si la règle est « par piste », plus les matchs concernés. */
export function estimateBallBoxes(
  category: string,
  courts: number,
  days: number,
  matches: BallMatch[],
) {
  const rule = ballRule(category)
  return (rule.perCourtPerDay ? courts * days : 0) + matches.filter(rule.perMatch).length
}
