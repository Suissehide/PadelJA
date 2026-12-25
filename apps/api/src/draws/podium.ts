import { join } from 'node:path'
import { formatOrdinal, type Locale, translate } from '@padelja/shared'
import { Resvg } from '@resvg/resvg-js'

/** Visuel podium (PJA-76) : SVG aux couleurs du club, rendu en PNG par resvg (polices embarquées, sans navigateur). */
export type PodiumFormat = 'square' | 'story'
export interface PodiumInput {
  tournament: string
  club: string
  color: string | null
  event: string
  date: string
  /** Places 1, 2, 3 (deux 3es possibles), noms déjà filtrés pour la vue publique (PJA-52). */
  rows: { place: number; names: string }[]
}

const FONTS = join(__dirname, '../../assets/fonts')
const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c)
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

export function podiumSvg(p: PodiumInput, format: PodiumFormat, locale: Locale = 'fr') {
  const W = 1080
  const H = format === 'story' ? 1920 : 1080
  const accent = p.color && /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#111111'
  const top = format === 'story' ? 260 : 90
  const rowsY = top + (format === 'story' ? 440 : 310)
  const gap = format === 'story' ? 230 : 140
  const h = gap - 26
  const rows = p.rows
    .slice(0, 4)
    .map((r, i) => {
      const y = rowsY + i * gap
      const ink = i === 0 ? '#ffffff' : '#111111'
      return `<g>
  <rect x="80" y="${y}" width="920" height="${h}" fill="${i === 0 ? accent : '#ffffff'}" stroke="#111111" stroke-width="4"/>
  <text x="120" y="${y + h / 2 + 26}" font-family="Anton" font-size="72" fill="${ink}">${formatOrdinal(locale, r.place)}</text>
  <text x="300" y="${y + h / 2 + 12}" font-family="IBM Plex Mono" font-size="34" fill="${ink}">${esc(clip(r.names, 34))}</text>
</g>`
    })
    .join('\n')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="#f3f0e8"/>
<rect x="0" y="0" width="${W}" height="24" fill="${accent}"/>
<text x="80" y="${top}" font-family="IBM Plex Mono" font-size="32" fill="#555555">${esc(clip(p.club.toUpperCase(), 44))}</text>
<text x="80" y="${top + 120}" font-family="Anton" font-size="110" fill="#111111">${translate(locale, 'visuel.podium')}</text>
<text x="80" y="${top + 200}" font-family="Anton" font-size="56" fill="${accent}">${esc(clip(p.event, 28))}</text>
<text x="80" y="${top + 260}" font-family="IBM Plex Mono" font-size="30" fill="#111111">${esc(clip(`${p.tournament} · ${p.date}`, 50))}</text>
${rows}
<text x="80" y="${H - 60}" font-family="IBM Plex Mono" font-size="26" fill="#555555">${translate(locale, 'visuel.resultats')}</text>
</svg>`
}

export function podiumPng(p: PodiumInput, format: PodiumFormat, locale: Locale = 'fr') {
  return new Resvg(podiumSvg(p, format, locale), {
    font: {
      fontFiles: [join(FONTS, 'Anton-Regular.ttf'), join(FONTS, 'IBMPlexMono-Medium.ttf')],
      loadSystemFonts: false,
      defaultFontFamily: 'IBM Plex Mono',
    },
  })
    .render()
    .asPng()
}

/** Carte de partage (PJA-91) : titre et lignes (poules, tableau, ordre de jeu), même charte que le podium. */
export function listPng(p: {
  title: string
  subtitle: string
  club: string
  color: string | null
  lines: string[]
  locale?: Locale
}) {
  const W = 1080
  const lines = p.lines.slice(0, 22)
  const H = Math.max(1080, 330 + lines.length * 56 + 120)
  const accent = p.color && /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#111111'
  const body = lines
    .map((l, i) => {
      const bold = /^\*.*\*$/.test(l)
      const text = esc(clip(l.replace(/\*/g, ''), 52))
      return `<text x="80" y="${330 + i * 56}" font-family="${bold ? 'Anton' : 'IBM Plex Mono'}" font-size="${bold ? 40 : 30}" fill="${bold ? accent : '#111111'}">${text}</text>`
    })
    .join('\n')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="#f3f0e8"/>
<rect x="0" y="0" width="${W}" height="24" fill="${accent}"/>
<text x="80" y="110" font-family="IBM Plex Mono" font-size="32" fill="#555555">${esc(clip(p.club.toUpperCase(), 44))}</text>
<text x="80" y="200" font-family="Anton" font-size="64" fill="#111111">${esc(clip(p.title, 30))}</text>
<text x="80" y="260" font-family="Anton" font-size="44" fill="${accent}">${esc(clip(p.subtitle.toUpperCase(), 40))}</text>
${body}
<text x="80" y="${H - 60}" font-family="IBM Plex Mono" font-size="26" fill="#555555">${translate(p.locale ?? 'fr', 'visuel.resultatsDirect')}</text>
</svg>`
  return new Resvg(svg, {
    font: {
      fontFiles: [join(FONTS, 'Anton-Regular.ttf'), join(FONTS, 'IBMPlexMono-Medium.ttf')],
      loadSystemFonts: false,
      defaultFontFamily: 'IBM Plex Mono',
    },
  })
    .render()
    .asPng()
}

/** Affiche d'annonce (PJA-104) : carré, story ou A4 imprimable (150 dpi), deux gabarits. */
export type PosterFormat = 'square' | 'story' | 'a4'
export type PosterTemplate = 'clair' | 'encre'
export interface PosterInput {
  tournament: string
  club: string
  color: string | null
  dates: string
  /** Épreuves : libellé et prix déjà formaté. */
  events: { label: string; price: string }[]
  deadline: string | null
  url: string
  /** Modules du QR (true = noir), carrés. */
  qr: boolean[][]
  /** Partenaires (Club Pro). */
  sponsors: string[]
}

const SIZES: Record<PosterFormat, [number, number]> = {
  square: [1080, 1080],
  story: [1080, 1920],
  a4: [1240, 1754],
}

export function posterSvg(
  p: PosterInput,
  format: PosterFormat,
  template: PosterTemplate,
  locale: Locale = 'fr',
) {
  const [W, H] = SIZES[format]
  const accent = p.color && /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#111111'
  const dark = template === 'encre'
  const bg = dark ? '#111111' : '#f3f0e8'
  const ink = dark ? '#f3f0e8' : '#111111'
  const soft = dark ? '#b8b4aa' : '#555555'
  const tall = format !== 'square'
  const m = 80
  const titleSize = tall ? 120 : 96
  // Titre sur deux lignes au plus, coupé aux espaces
  const words = p.tournament.toUpperCase().split(/\s+/)
  const max = Math.floor((W - 2 * m) / (titleSize * 0.46))
  const title: string[] = []
  for (const w of words) {
    const last = title.length - 1
    if (last >= 0 && `${title[last]} ${w}`.length <= max) title[last] = `${title[last]} ${w}`
    else title.push(w)
  }
  let y = tall ? 220 : 140
  const out: string[] = [
    `<rect width="${W}" height="${H}" fill="${bg}"/>`,
    `<rect x="0" y="0" width="${W}" height="28" fill="${accent}"/>`,
    `<text x="${m}" y="${y}" font-family="IBM Plex Mono" font-size="32" fill="${soft}">${esc(clip(p.club.toUpperCase(), 48))}</text>`,
  ]
  y += 30
  for (const line of title.slice(0, 2)) {
    y += titleSize
    out.push(
      `<text x="${m}" y="${y}" font-family="Anton" font-size="${titleSize}" fill="${ink}">${esc(clip(line, max))}</text>`,
    )
  }
  y += 80
  out.push(
    `<text x="${m}" y="${y}" font-family="Anton" font-size="58" fill="${accent === '#111111' && dark ? ink : accent}">${esc(p.dates.toUpperCase())}</text>`,
  )
  y += 40
  const rows = p.events.slice(0, tall ? 8 : 4)
  for (const e of rows) {
    y += 64
    out.push(
      `<line x1="${m}" y1="${y + 18}" x2="${W - m}" y2="${y + 18}" stroke="${ink}" stroke-width="3"/>`,
      `<text x="${m}" y="${y}" font-family="IBM Plex Mono" font-size="36" fill="${ink}">${esc(clip(e.label, 30))}</text>`,
      `<text x="${W - m}" y="${y}" text-anchor="end" font-family="IBM Plex Mono" font-size="36" fill="${ink}">${esc(e.price)}</text>`,
    )
  }
  if (p.events.length > rows.length)
    out.push(
      `<text x="${m}" y="${y + 56}" font-family="IBM Plex Mono" font-size="30" fill="${soft}">${translate(locale, 'visuel.autresEpreuves', { n: p.events.length - rows.length })}</text>`,
    )
  // QR et appel à l'inscription en bas
  const qrSize = tall ? 340 : 250
  const qy = H - m - qrSize - (p.sponsors.length ? 60 : 0)
  const cell = qrSize / (p.qr.length + 2)
  const modules = p.qr
    .flatMap((row, r) =>
      row.map((on, c) =>
        on
          ? `<rect x="${(c + 1) * cell}" y="${(r + 1) * cell}" width="${cell + 0.5}" height="${cell + 0.5}"/>`
          : '',
      ),
    )
    .join('')
  out.push(
    `<g transform="translate(${W - m - qrSize} ${qy})"><rect width="${qrSize}" height="${qrSize}" fill="#ffffff"/><g fill="#111111" shape-rendering="crispEdges">${modules}</g></g>`,
    `<text x="${m}" y="${qy + 70}" font-family="Anton" font-size="${tall ? 72 : 56}" fill="${ink}">${translate(locale, 'visuel.inscriptions')}</text>`,
    // Adresse sur deux lignes (site, puis chemin) : elle tient à gauche du QR
    ...p.url
      .replace(/^https?:\/\//, '')
      .replace('/', '\n/')
      .split('\n')
      .map(
        (l, i) =>
          `<text x="${m}" y="${qy + 130 + i * 40}" font-family="IBM Plex Mono" font-size="30" fill="${ink}">${esc(clip(l, Math.floor((W - 2 * m - qrSize - 30) / 18)))}</text>`,
      ),
  )
  if (p.deadline)
    out.push(
      `<text x="${m}" y="${qy + 230}" font-family="IBM Plex Mono" font-size="28" fill="${soft}">${esc(p.deadline)}</text>`,
    )
  if (p.sponsors.length)
    out.push(
      `<text x="${m}" y="${H - m + 20}" font-family="IBM Plex Mono" font-size="26" fill="${soft}">${esc(clip(translate(locale, 'visuel.partenaires', { names: p.sponsors.join(' · ') }), Math.floor((W - 2 * m) / 16)))}</text>`,
    )
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">\n${out.join('\n')}\n</svg>`
}

export const posterPng = (
  p: PosterInput,
  format: PosterFormat,
  template: PosterTemplate,
  locale: Locale = 'fr',
) =>
  new Resvg(posterSvg(p, format, template, locale), {
    font: {
      fontFiles: [join(FONTS, 'Anton-Regular.ttf'), join(FONTS, 'IBMPlexMono-Medium.ttf')],
      loadSystemFonts: false,
      defaultFontFamily: 'IBM Plex Mono',
    },
  })
    .render()
    .asPng()
