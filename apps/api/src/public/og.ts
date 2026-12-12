import { join } from 'node:path'
import { Resvg } from '@resvg/resvg-js'

/**
 * Aperçu des liens partagés (WhatsApp, Facebook, iMessage, Slack…). L'app web est une page unique :
 * ses balises sont posées en JavaScript, que les robots d'aperçu n'exécutent pas. nginx leur envoie
 * donc cette page HTML, rendue par l'API, avec le titre, le résumé et une image 1200 x 630 du tournoi.
 */
export const OG_PAGES = ['t', 'inscription', 'podium'] as const
export type OgPage = (typeof OG_PAGES)[number]

export interface OgTournament {
  code: string
  name: string
  club: string
  color: string | null
  status: string
  startsOn: string
  endsOn: string
  /** Épreuves, « P100 M ». */
  events: string[]
  played: number
  total: number
}

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  )
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

/** « 2026-12-15 » → « 15 décembre » (jour sans heure, lu en UTC). */
const day = (iso: string, opts: Intl.DateTimeFormatOptions = {}) =>
  new Date(`${iso}T00:00:00Z`)
    .toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC', ...opts })
    .replace(/^1 /, '1er ')

/** « 15 décembre 2026 », « 15 et 16 décembre 2026 », « 31 décembre 2026 au 1er janvier 2027 ». */
export function ogDates(startsOn: string, endsOn: string) {
  const year = { year: 'numeric' } as const
  if (startsOn === endsOn) return day(startsOn, year)
  const [a, b] = [new Date(`${startsOn}T00:00:00Z`), new Date(`${endsOn}T00:00:00Z`)]
  const sameMonth = a.getUTCMonth() === b.getUTCMonth() && a.getUTCFullYear() === b.getUTCFullYear()
  const next = b.getTime() - a.getTime() === 86_400_000
  if (sameMonth)
    return `${a.getUTCDate() === 1 ? '1er' : a.getUTCDate()}${next ? ' et ' : ' au '}${day(endsOn, year)}`
  return `${day(startsOn, a.getUTCFullYear() === b.getUTCFullYear() ? {} : year)} au ${day(endsOn, year)}`
}

const LIVE = new Set(['IN_PROGRESS'])
const DONE = new Set(['FINISHED', 'EXPORTED', 'ARCHIVED'])

/** Mot d'état affiché sur l'image et en tête du résumé. */
export function ogState(t: Pick<OgTournament, 'status' | 'played' | 'total'>) {
  if (t.status === 'REGISTRATION_OPEN') return 'Inscriptions ouvertes'
  if (LIVE.has(t.status)) return t.total ? `En direct · ${t.played}/${t.total} matchs` : 'En direct'
  if (DONE.has(t.status)) return 'Résultats'
  if (t.status === 'DRAWS_PUBLISHED') return 'Tableaux publiés'
  return 'Inscriptions closes'
}

export function ogText(page: OgPage, t: OgTournament) {
  const dates = ogDates(t.startsOn, t.endsOn)
  const events = t.events.join(', ')
  if (page === 'inscription')
    return {
      title: `S'inscrire · ${t.name}`,
      description: `Inscription en ligne au ${t.name} (${t.club}), ${dates}${events ? ` : ${events}` : ''}.`,
    }
  if (page === 'podium')
    return {
      title: `Podium · ${t.name}`,
      description: `Podium et résultats du ${t.name} (${t.club}), ${dates}.`,
    }
  const what = LIVE.has(t.status)
    ? 'ordre de jeu, scores en direct et tableaux'
    : DONE.has(t.status)
      ? 'résultats, tableaux et podium'
      : t.status === 'REGISTRATION_OPEN'
        ? 'inscription en ligne, épreuves et ordre de jeu'
        : 'tableaux, poules et ordre de jeu'
  return {
    title: `${t.name} · ${t.club}`,
    description: `${ogState(t)} · ${dates}${events ? ` · ${events}` : ''}. Suis le tournoi sans compte : ${what}.`,
  }
}

const GENERIC = {
  title: 'Padel JA · Tournois de padel',
  description:
    'Suis un tournoi de padel en direct : ordre de jeu, scores, tableaux et convocations, sans compte.',
}

/** Page HTML lue par les robots d'aperçu : balises Open Graph et Twitter, texte et lien pour les humains. */
export function ogHtml(p: {
  url: string
  image: string | null
  title?: string
  description?: string
}) {
  const title = esc(p.title ?? GENERIC.title)
  const description = esc(p.description ?? GENERIC.description)
  const url = esc(p.url)
  const image = p.image
    ? `<meta property="og:image" content="${esc(p.image)}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${title}">
<meta name="twitter:image" content="${esc(p.image)}">`
    : ''
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>${title}</title>
<meta name="description" content="${description}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Padel JA">
<meta property="og:locale" content="fr_FR">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
${image}
<meta name="twitter:card" content="${p.image ? 'summary_large_image' : 'summary'}">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${description}">
</head>
<body>
<h1>${title}</h1>
<p>${description}</p>
<p><a href="${url}">Ouvrir dans Padel JA</a></p>
</body>
</html>
`
}

const FONTS = join(__dirname, '../../assets/fonts')

/** Coupe le nom en deux lignes au plus, aux espaces. */
function twoLines(name: string, max: number) {
  const words = name.toUpperCase().split(/\s+/).filter(Boolean)
  const lines: string[] = []
  for (const w of words) {
    const last = lines.length - 1
    if (last >= 0 && `${lines[last]} ${w}`.length <= max) lines[last] = `${lines[last]} ${w}`
    else lines.push(w)
  }
  if (lines.length <= 2) return lines
  return [lines[0] ?? '', clip(lines.slice(1).join(' '), max)]
}

/** Image d'aperçu 1200 x 630 (format des grands aperçus), charte du podium et couleur du club. */
export function ogCardSvg(t: OgTournament) {
  const W = 1200
  const H = 630
  const accent = t.color && /^#[0-9a-f]{6}$/i.test(t.color) ? t.color : '#111111'
  const lines = twoLines(t.name, 22)
  const size = lines.length > 1 ? 96 : 120
  const title = lines
    .map(
      (l, i) =>
        `<text x="80" y="${(lines.length > 1 ? 230 : 270) + i * (size + 6)}" font-family="Anton" font-size="${size}" fill="#111111">${esc(l)}</text>`,
    )
    .join('\n')
  const state = ogState(t).toUpperCase()
  const pill = 34 + state.length * 19
  const events = clip(t.events.join(' · '), 48)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="#f3f0e8"/>
<rect x="0" y="0" width="${W}" height="24" fill="${accent}"/>
<text x="80" y="110" font-family="IBM Plex Mono" font-size="30" fill="#555555">${esc(clip(`${t.club} · ${ogDates(t.startsOn, t.endsOn)}`.toUpperCase(), 60))}</text>
${title}
<rect x="80" y="${H - 190}" width="${pill}" height="56" fill="${accent}"/>
<text x="97" y="${H - 151}" font-family="IBM Plex Mono" font-size="30" fill="#ffffff">${esc(state)}</text>
<text x="80" y="${H - 70}" font-family="IBM Plex Mono" font-size="28" fill="#111111">${esc(events)}</text>
<text x="${W - 80}" y="${H - 70}" text-anchor="end" font-family="Anton" font-size="40" fill="#111111">PADEL JA</text>
</svg>`
}

export function ogCardPng(t: OgTournament) {
  return new Resvg(ogCardSvg(t), {
    font: {
      fontFiles: [join(FONTS, 'Anton-Regular.ttf'), join(FONTS, 'IBMPlexMono-Medium.ttf')],
      loadSystemFonts: false,
      defaultFontFamily: 'IBM Plex Mono',
    },
  })
    .render()
    .asPng()
}
