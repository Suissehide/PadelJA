import { en } from './en'
import { es } from './es'
import { fr, type MessageKey, type Messages } from './fr'
import { PHRASES } from './phrases'

export type { MessageKey } from './fr'

/** Langues disponibles (PJA-101) : ajouter une langue = un fichier et une ligne ici. */
export const MESSAGES = { fr, en, es } satisfies Record<string, Messages>
export type Locale = keyof typeof MESSAGES
export const LOCALES = Object.keys(MESSAGES) as Locale[]
export const LOCALE_NAMES: Record<Locale, string> = { fr: 'Français', en: 'English', es: 'Español' }
export const DEFAULT_LOCALE: Locale = 'fr'

/** Langue la plus proche d'une liste de préférences (« es-ES », en-GB;q=0.8…), français à défaut. */
export function pickLocale(...prefs: (string | null | undefined)[]): Locale {
  for (const pref of prefs)
    for (const part of (pref ?? '').split(',')) {
      const code = part.trim().slice(0, 2).toLowerCase()
      if (code in MESSAGES) return code as Locale
    }
  return DEFAULT_LOCALE
}

/** Valeurs des `{nom}` d'un texte ; absente (null, undefined) = rien d'affiché. */
export type Vars = Record<string, string | number | null | undefined>

/** Texte traduit, `{nom}` remplacé par `vars.nom` ; repli sur le français. */
export function translate(locale: Locale, key: MessageKey, vars: Vars = {}) {
  const text: string = MESSAGES[locale]?.[key] ?? fr[key]
  return text.replace(/\{(\w+)\}/g, (_, k: string) =>
    k in vars ? String(vars[k] ?? '') : `{${k}}`,
  )
}

/** Dates et nombres : anglais britannique (24 h, jour avant mois), pas américain. */
export const INTL: Record<Locale, string> = { fr: 'fr-FR', en: 'en-GB', es: 'es-ES' }

/** Date et heure au format de la langue, à l'heure du tournoi (Paris). */
export const formatDateTime = (
  locale: Locale,
  iso: string | Date,
  opts: Intl.DateTimeFormatOptions,
) => new Date(iso).toLocaleString(INTL[locale], { timeZone: 'Europe/Paris', ...opts })

/** Clés à deux formes (`x.one`, `x.other`) : on ne garde que la racine. */
export type PluralKey = {
  [K in MessageKey]: K extends `${infer Base}.one`
    ? `${Base}.other` extends MessageKey
      ? Base
      : never
    : never
}[MessageKey]

/** Singulier ou pluriel (`{n}` rempli) : zéro est singulier en français, pluriel ailleurs. Pas d'Intl.PluralRules sur Hermes. */
export function translatePlural(locale: Locale, key: PluralKey, n: number, vars: Vars = {}) {
  const one = locale === 'fr' ? n < 2 : n === 1
  return translate(locale, `${key}.${one ? 'one' : 'other'}` as MessageKey, { n, ...vars })
}

/** « 1 240 », « 1,240 », « 1.240 ». */
export const formatNumber = (locale: Locale, n: number, opts?: Intl.NumberFormatOptions) =>
  n.toLocaleString(INTL[locale], { useGrouping: true, ...opts })

/** Montant en euros ; centimes masqués s'ils sont nuls (« 12 € », « 12,50 € »), sauf avec `cents`. */
export const formatMoney = (locale: Locale, amountCents: number, opts: { cents?: boolean } = {}) =>
  (amountCents / 100).toLocaleString(INTL[locale], {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: opts.cents || amountCents % 100 ? 2 : 0,
  })

/** Rang : « 1er », « 2nd », « 3.º ». */
export function formatOrdinal(locale: Locale, n: number) {
  if (locale === 'es') return `${n}.º`
  if (locale === 'fr') return n === 1 ? '1er' : `${n}e`
  const teen = n % 100 >= 11 && n % 100 <= 13
  return `${n}${teen ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`
}

const GENDER_KEYS = {
  Messieurs: 'gender.MEN',
  Dames: 'gender.WOMEN',
  Mixte: 'gender.MIXED',
} as const
const SHORT_GENDER_KEYS = {
  M: 'label.menShort',
  D: 'label.womenShort',
  X: 'label.mixedShort',
} as const
const ROUND_KEYS = {
  Finale: 'label.final',
  'Demi-finales': 'label.semis',
  'Quarts de finale': 'label.quarters',
} as const

const straight = (text: string) => text.replace(/’/g, "'")
const escaped = (text: string) => text.replace(/[.*+?^$()|[\]\\]/g, '\\$&')
type Phrases = readonly (readonly [string, string, string])[]

/**
 * Traducteur d'une liste de phrases : fixes par leur texte, à variables par motif (les plus précises
 * d'abord). Une variable qui n'est pas elle-même une phrase connue passe par `value`.
 */
export function phraseTranslator(
  phrases: Phrases,
  value: (locale: Locale, text: string) => string = (_, text) => text,
) {
  const fixedPhrases = new Map(
    phrases.filter(([f]) => !f.includes('{')).map((p) => [straight(p[0]), p]),
  )
  const patterns = phrases
    .filter(([f]) => f.includes('{'))
    .map((p) => ({
      p,
      names: [...p[0].matchAll(/\{(\w+)\}/g)].map((m) => m[1] ?? ''),
      weight: p[0].replace(/\{\w+\}/g, '').length,
      re: new RegExp(`^${escaped(straight(p[0])).replace(/\{\w+\}/g, '(.+?)')}$`),
    }))
    .sort((a, b) => b.weight - a.weight)
  return function phrase(locale: Locale, text: string): string | null {
    if (locale === 'fr') return text
    const col = locale === 'en' ? 1 : 2
    const plain = straight(text)
    const fixed = fixedPhrases.get(plain)
    if (fixed) return fixed[col]
    for (const { p, names, re } of patterns) {
      const m = plain.match(re)
      if (!m) continue
      const vars = Object.fromEntries(
        names.map((n, i) => {
          const v = m[i + 1] ?? ''
          return [n, phrase(locale, v) ?? value(locale, v)]
        }),
      )
      return p[col].replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '')
    }
    return null
  }
}

/** Phrase de l'API (erreur, alerte, motif, libellé fixe) dans la langue voulue ; null si elle n'est pas connue. */
export const translatePhrase = phraseTranslator(PHRASES)

/**
 * Libellé composé en français par l'API (« P100 Messieurs », « Poule B · T2 », « Demi-finales »,
 * « Piste 3 ») dans la langue voulue. Tout ce qui n'est pas reconnu, un nom choisi par le club par
 * exemple, reste tel quel.
 */
export function translateLabel(locale: Locale, label: string): string {
  if (locale === 'fr') return label
  // Format de match : chaque morceau doit être connu, sinon le texte entier reste tel quel
  const pieces = label.split(', ').map((p) => translatePhrase(locale, p))
  if (pieces.length > 1 && pieces.every(Boolean)) return pieces.join(', ')
  const phrase = translatePhrase(locale, label)
  if (phrase) return phrase
  return label
    .split(' · ')
    .map((part) => {
      if (part in ROUND_KEYS) return translate(locale, ROUND_KEYS[part as keyof typeof ROUND_KEYS])
      const event = part.match(/^(.+) (Messieurs|Dames|Mixte)$/)
      if (event)
        return `${event[1]} ${translate(locale, GENDER_KEYS[event[2] as keyof typeof GENDER_KEYS])}`
      const short = part.match(/^(P\d+) ([MDX])$/)
      if (short)
        return `${short[1]} ${translate(locale, SHORT_GENDER_KEYS[short[2] as keyof typeof SHORT_GENDER_KEYS])}`
      const round = part.match(/^1\/(\d+)e de finale$/)
      if (round?.[1])
        // « 1/8 » se dit par le nombre de paires en anglais : « Round of 16 »
        return translate(locale, 'label.roundOf', {
          n: locale === 'en' ? Number(round[1]) * 2 : round[1],
        })
      const pool = part.match(/^Poule (\w+)$/)
      if (pool?.[1]) return translate(locale, 'label.pool', { name: pool[1] })
      const poolRound = part.match(/^T(\d+)$/)
      if (poolRound?.[1]) return translate(locale, 'label.poolRound', { n: poolRound[1] })
      const places = part.match(/^Classement (\d+-\d+)$/)
      if (places?.[1]) return translate(locale, 'label.places', { range: places[1] })
      const court = part.match(/^Piste (\d+)$/i)
      if (court?.[1]) return translate(locale, 'label.court', { n: court[1] })
      return translatePhrase(locale, part) ?? part
    })
    .join(' · ')
}
