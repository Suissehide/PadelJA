import { getRules, MATCH_FORMATS } from './rules'
import { RULES_2026_2027 } from './season-2026-2027'
import type { CategorySpec, MatchFormatCode } from './types'

/** Places en jeu d'un match : « 1-4 » = demi-finale du tableau principal, « 5-8 » = classement. */
export function parseSection(section: string) {
  const [first = 0, last = 0] = section.split('-').map(Number)
  return { main: first === 1, last }
}

/** Cahier des charges d'une catégorie ; une saison enregistrée sans ce chapitre garde celui de 2026-2027. */
export function categorySpec(category: string, version?: string): CategorySpec | null {
  const specs = getRules(version).specs ?? RULES_2026_2027.specs
  return (specs as Record<string, CategorySpec> | undefined)?.[category] ?? null
}

/** Format minimum exigé pour un match (`section` null : poules) ; null si tous les formats sont permis. */
export function minFormat(
  category: string,
  section: string | null,
  version?: string,
): MatchFormatCode | null {
  const spec = categorySpec(category, version)
  if (!spec) return null
  if (!section) return spec.format
  const { main, last } = parseSection(section)
  if (!main) return spec.classification
  return spec.late && last <= spec.late.round ? spec.late.format : spec.format
}

/** Le format atteint-il le minimum ? Du plus long au plus court : A1, A2, B1… D2, puis E et F. */
export const meetsFormat = (code: MatchFormatCode, min: MatchFormatCode | null) =>
  !min || MATCH_FORMATS.indexOf(code) <= MATCH_FORMATS.indexOf(min)

/** Format à jouer : celui de l'épreuve, relevé au minimum du tour s'il est trop court. */
export function raiseFormat(
  code: MatchFormatCode,
  category: string,
  section: string | null,
  version?: string,
): MatchFormatCode {
  const min = minFormat(category, section, version)
  return min && !meetsFormat(code, min) ? min : code
}
