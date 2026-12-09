/** Catégories d'épreuves FFT padel (valeur = points du vainqueur). Référentiel complet : PJA-15. */
export const CATEGORIES = ['P25', 'P100', 'P250', 'P500', 'P1000', 'P1500', 'P2000'] as const
export type Category = (typeof CATEGORIES)[number]

export function isCategory(value: string): value is Category {
  return (CATEGORIES as readonly string[]).includes(value)
}
