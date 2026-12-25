import type { Metadata } from 'next'
import { en } from './en'
import { es } from './es'
import { type Dictionary, format, isLocale, LOCALES, type Locale, localePath } from './locales'

const DICTIONARIES: Record<Locale, Dictionary | null> = { fr: null, en, es }

/** Traduction côté serveur (titres et descriptions). */
export const serverT = (locale: string) => (text: string, vars?: Record<string, string | number>) =>
  format(isLocale(locale) ? DICTIONARIES[locale] : null, text, vars)

/** Adresse canonique dans la langue de la page, et ses équivalents dans les autres (hreflang). */
export const alternates = (locale: string, path: string): Metadata['alternates'] => ({
  canonical: localePath(isLocale(locale) ? locale : 'fr', path),
  languages: {
    ...Object.fromEntries(LOCALES.map((l) => [l, localePath(l, path)])),
    'x-default': path,
  },
})

type Props = { params: Promise<{ locale: string }> }

/** `generateMetadata` d'une page fixe : titre et description en français, traduits selon l'adresse. */
export const pageMetadata =
  (path: string, title: string, description: string) =>
  async ({ params }: Props): Promise<Metadata> => {
    const { locale } = await params
    const t = serverT(locale)
    return {
      title: t(title),
      description: t(description),
      alternates: alternates(locale, path),
    }
  }
