import { getRules } from './rules'
import type { Gender } from './types'

export type PointsOptions = {
  /** Paires ayant participé à l'épreuve (compte pour P25 à P250). */
  pairs: number
  gender?: Gender
  version?: string
}

/**
 * Points FFT de chaque joueur d'une paire classée au rang `rank` (1 = vainqueur).
 * P25 à P250 : selon le nombre de paires. P500 et plus : barème unique, dames à part.
 * Moins de 4 paires : épreuve non homologuée, 0 point.
 */
export function pointsFor(category: string, rank: number, options: PointsOptions): number {
  const rules = getRules(options.version)
  const { pairBrackets, byPairs, fixed } = rules.points
  if (!rules.categories.includes(category)) throw new Error(`Catégorie inconnue : ${category}`)
  if (!Number.isInteger(rank) || rank < 1 || rank > options.pairs)
    throw new Error(`Rang ${rank} impossible pour ${options.pairs} paires`)
  if (options.pairs < rules.minPairsForHomologation) return 0

  const fixedTable = fixed[category]
  // ponytail: les mixtes P500+ prennent le barème messieurs ; à confirmer avec le JAP pilote
  const table = fixedTable
    ? options.gender === 'WOMEN'
      ? fixedTable.women
      : fixedTable.men
    : byPairs[category]?.[bracketIndex(pairBrackets, options.pairs)]
  if (!table) throw new Error(`Pas de barème pour ${category}`)
  return table[Math.min(rank, table.length) - 1] ?? 0
}

/** Rang partagé (ex. 5e-8e, perdants des quarts) : toutes les paires prennent le rang le moins favorable. */
export function sharedRankPoints(
  category: string,
  from: number,
  to: number,
  options: PointsOptions,
) {
  if (to < from) throw new Error('Rangs inversés')
  return pointsFor(category, to, options)
}

function bracketIndex(brackets: readonly number[], pairs: number) {
  const i = brackets.findIndex((max) => pairs <= max)
  return i === -1 ? brackets.length - 1 : i
}

/** Barème complet d'une catégorie pour un nombre de paires (calculateur public, PJA-66). */
export function pointsTable(category: string, options: PointsOptions): number[] {
  return Array.from({ length: options.pairs }, (_, i) => pointsFor(category, i + 1, options))
}
