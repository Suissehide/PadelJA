import { categorySpec, parseSection } from './requirements'
import type { AgeGroup } from './types'

/**
 * Balles neuves (PJA-93), d'après le cahier des charges de la saison (`specs` du référentiel).
 * Une « boîte » = 3 balles neuves. Le changement au 3e set des matchs A1 (P2000, P3000) se compte à la main.
 */
// ponytail: « par piste » lu comme une boîte par piste et par jour ; à confirmer avec le JAP pilote (PJA-32)
export type BallMatch = {
  /** Places en jeu du match de tableau (« 1-4 » = demi-finale), null pour un match de poule. */
  section: string | null
}
export type BallEvent = { category: string; ageGroup?: AgeGroup; version?: string }

export function ballRule({ category, ageGroup, version }: BallEvent) {
  const balls = categorySpec(category, version)?.balls
  // Jeunes (page 2) : 3 balles par piste, rien par match
  const youth = !!ageGroup?.startsWith('U') && !!balls?.perCourt
  return {
    perCourtPerDay: !!balls?.perCourt,
    /** Le match demande une boîte neuve. */
    perMatch: (m: BallMatch) => {
      if (!balls || youth) return false
      if (!m.section) return balls.perMatchFrom === 'ALL'
      const { main, last } = parseSection(m.section)
      const limit = main ? balls.perMatchFrom : balls.classificationTo
      return limit === 'ALL' || (limit !== null && last <= limit)
    },
  }
}

/** Boîtes à prévoir pour une épreuve : pistes × jours si la règle est « par piste », plus les matchs concernés. */
export function estimateBallBoxes(
  event: BallEvent,
  courts: number,
  days: number,
  matches: BallMatch[],
) {
  const rule = ballRule(event)
  return (rule.perCourtPerDay ? courts * days : 0) + matches.filter(rule.perMatch).length
}
