import { en } from './en'
import { es } from './es'
import { fr, type MessageKey, type Messages } from './fr'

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

/** Texte traduit, `{nom}` remplacé par `vars.nom` ; repli sur le français. */
export function translate(
  locale: Locale,
  key: MessageKey,
  vars: Record<string, string | number> = {},
) {
  const text: string = MESSAGES[locale]?.[key] ?? fr[key]
  return text.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`))
}

/** Date et heure au format de la langue, à l'heure du tournoi (Paris). */
export const formatDateTime = (
  locale: Locale,
  iso: string | Date,
  opts: Intl.DateTimeFormatOptions,
) => new Date(iso).toLocaleString(locale, { timeZone: 'Europe/Paris', ...opts })
