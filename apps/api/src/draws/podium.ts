import { join } from 'node:path'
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

export function podiumSvg(p: PodiumInput, format: PodiumFormat) {
  const W = 1080
  const H = format === 'story' ? 1920 : 1080
  const accent = p.color && /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#111111'
  const top = format === 'story' ? 260 : 90
  const medal = ['', '1er', '2e', '3e']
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
  <text x="120" y="${y + h / 2 + 26}" font-family="Anton" font-size="72" fill="${ink}">${medal[r.place] ?? `${r.place}e`}</text>
  <text x="300" y="${y + h / 2 + 12}" font-family="IBM Plex Mono" font-size="34" fill="${ink}">${esc(clip(r.names, 34))}</text>
</g>`
    })
    .join('\n')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="#f3f0e8"/>
<rect x="0" y="0" width="${W}" height="24" fill="${accent}"/>
<text x="80" y="${top}" font-family="IBM Plex Mono" font-size="32" fill="#555555">${esc(clip(p.club.toUpperCase(), 44))}</text>
<text x="80" y="${top + 120}" font-family="Anton" font-size="110" fill="#111111">PODIUM</text>
<text x="80" y="${top + 200}" font-family="Anton" font-size="56" fill="${accent}">${esc(clip(p.event, 28))}</text>
<text x="80" y="${top + 260}" font-family="IBM Plex Mono" font-size="30" fill="#111111">${esc(clip(`${p.tournament} · ${p.date}`, 50))}</text>
${rows}
<text x="80" y="${H - 60}" font-family="IBM Plex Mono" font-size="26" fill="#555555">Résultats sur padelja.fr</text>
</svg>`
}

export function podiumPng(p: PodiumInput, format: PodiumFormat) {
  return new Resvg(podiumSvg(p, format), {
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
<text x="80" y="${H - 60}" font-family="IBM Plex Mono" font-size="26" fill="#555555">Résultats en direct sur padelja.fr</text>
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
