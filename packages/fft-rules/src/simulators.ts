import { pointsFor } from './points'
import { getRules } from './rules'
import type { Gender } from './types'

export type SimPlayer = {
  sex: 'M' | 'F' /** Classement national, null = non classé. */
  ranking: number | null
}

/**
 * Catégories où la paire peut s'inscrire selon les classements (PJA-102) : aucun des deux joueurs
 * ne doit être dans le top N interdit de la catégorie, compté dans son propre classement.
 */
export function accessibleCategories(
  gender: Gender,
  players: readonly SimPlayer[],
  version?: string,
): string[] {
  const rules = getRules(version)
  return rules.categories.filter((c) => {
    const cap = rules.rankingCaps?.[c]
    if (!cap || (gender === 'MIXED' && !cap.mixed)) return true
    return players.every(
      (p) => p.ranking === null || p.ranking > (p.sex === 'F' ? cap.women : cap.men),
    )
  })
}

export type TargetOption = { category: string; place: number; points: number }

/**
 * Résultats qui rapportent au moins `missing` points (PJA-102) : pour chaque catégorie, la place
 * la moins bonne qui suffit, dans un tableau de `pairs` paires.
 * ponytail: un seul résultat ajouté ; le vrai classement retient les meilleurs résultats sur 12 mois.
 */
export function placesForPoints(
  missing: number,
  options: { pairs: number; gender?: Gender; version?: string },
): TargetOption[] {
  const out: TargetOption[] = []
  for (const category of getRules(options.version).categories) {
    for (let place = options.pairs; place >= 1; place--) {
      const points = pointsFor(category, place, options)
      if (points >= missing) {
        out.push({ category, place, points })
        break
      }
    }
  }
  return out
}

/** Délai par défaut du cut d'une catégorie, en jours avant le tournoi ; null = pas de cut imposé. */
export const defaultCutDays = (category: string, version?: string): number | null =>
  getRules(version).cutDays?.[category] ?? null
