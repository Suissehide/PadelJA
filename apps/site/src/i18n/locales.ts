import type { Locale } from '@padelja/shared'

export type { Locale }

/** Langues de la vitrine : le français sans préfixe d'adresse, les autres sous /en et /es. */
export const LOCALES = ['fr', 'en', 'es'] as const satisfies readonly Locale[]
export const LOCALE_NAMES: Record<Locale, string> = { fr: 'Français', en: 'English', es: 'Español' }
/** Dates et nombres (anglais britannique, comme dans l'app). */
export const INTL: Record<Locale, string> = { fr: 'fr-FR', en: 'en-GB', es: 'es-ES' }

export const isLocale = (v: string): v is Locale => (LOCALES as readonly string[]).includes(v)

/** « /tarifs » → « /en/tarifs » ; le français reste sans préfixe. */
export const localePath = (locale: Locale, path: string) =>
  locale === 'fr' ? path : `/${locale}${path === '/' ? '' : path}`

/** Adresse sans sa langue : « /en/tarifs » → « /tarifs ». */
export const barePath = (path: string) => path.replace(/^\/(?:fr|en|es)(?=\/|$)/, '') || '/'

/** Place d'un classement : « 1re », « 2nd », « 3.º ». */
export function ordinal(locale: Locale, n: number) {
  if (locale === 'fr') return n === 1 ? '1re' : `${n}e`
  if (locale === 'es') return `${n}.º`
  const teen = n % 100 >= 11 && n % 100 <= 13
  return `${n}${teen ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`
}

export type Vars = Record<string, string | number>
/** Textes d'une langue, indexés par le texte français écrit dans les pages. */
export type Dictionary = Record<string, string>

/** Texte traduit, `{nom}` remplacé par `vars.nom` ; repli sur le français. */
export function format(dictionary: Dictionary | null, text: string, vars?: Vars) {
  const found = dictionary?.[text] ?? text
  return vars ? found.replace(/\{(\w+)\}/g, (all, k: string) => String(vars[k] ?? all)) : found
}
