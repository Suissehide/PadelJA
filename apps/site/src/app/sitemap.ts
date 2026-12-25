import { ACADEMY_THEMES } from '@padelja/fft-rules'
import type { MetadataRoute } from 'next'
import { FEATURES } from '@/components/features'
import { LOCALES, localePath } from '@/i18n/locales'

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://padelja.qwetle.fr'

const PAGES = [
  '',
  'jap',
  'clubs',
  'joueurs',
  'tarifs',
  'faq',
  'fonctionnalites',
  'guide-organiser-tournoi-padel',
  'types-tournois-padel',
  'tournoi-padel-entreprise',
  'tournois',
  'outils',
  'outils/tableau',
  'outils/bareme',
  'outils/simulateurs',
  'outils/tableaux-vierges',
  'outils/note-de-frais',
  'outils/score',
  'outils/americano',
  'academie',
  'academie/examen',
  'mentions-legales',
  'cgu',
  'confidentialite',
  'robot',
]

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    ...PAGES,
    ...FEATURES.map((f) => f.slug),
    ...Object.keys(ACADEMY_THEMES).map((t) => `academie/${t}`),
  ].flatMap((p) => {
    const url = (l: (typeof LOCALES)[number]) => `${SITE_URL}${localePath(l, `/${p}`)}`
    const languages = Object.fromEntries(LOCALES.map((l) => [l, url(l)]))
    return LOCALES.map((l) => ({ url: url(l), alternates: { languages } }))
  })
}
