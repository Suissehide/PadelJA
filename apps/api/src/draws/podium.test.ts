import { describe, expect, it } from 'vitest'
import { podiumPng, podiumSvg, posterPng, posterSvg } from './podium'

const input = {
  tournament: 'Open du Lac',
  club: 'Padel Club Bordeaux Lac',
  color: '#0a7d3b',
  event: 'P100 Messieurs',
  date: '12 déc. 2026',
  rows: [
    { place: 1, names: 'Léa M. / Max <Durand>' },
    { place: 2, names: 'Inès T. / Tom R.' },
    { place: 3, names: 'Zoé H. / Hugo B.' },
  ],
}

describe('visuel podium', () => {
  it('échappe les noms et rend un PNG carré et story en moins de 3 s', () => {
    expect(podiumSvg(input, 'square')).toContain('&lt;Durand&gt;')
    expect(podiumSvg(input, 'square')).toContain('Résultats sur')
    expect(podiumSvg(input, 'square', 'es')).toContain('PODIO')
    const t = performance.now()
    for (const [format, h] of [
      ['square', 1080],
      ['story', 1920],
    ] as const) {
      const png = podiumPng(input, format)
      expect(png.subarray(1, 4).toString()).toBe('PNG')
      expect(png.readUInt32BE(16)).toBe(1080)
      expect(png.readUInt32BE(20)).toBe(h)
    }
    expect(performance.now() - t).toBeLessThan(3000)
  })
})

describe('affiche d’annonce (PJA-104)', () => {
  const poster = {
    tournament: 'Open <du> Lac de Bordeaux Métropole',
    club: 'Padel Club Bordeaux Lac',
    color: '#0a7d3b',
    dates: '12 au 13 décembre 2026',
    events: [
      { label: 'P100 Messieurs', price: '40 €' },
      { label: 'P25 Dames', price: '' },
    ],
    deadline: 'Avant le 5 décembre',
    url: 'https://padelja.fr/inscription/K7M2QP',
    qr: [
      [true, false],
      [false, true],
    ],
    sponsors: ['Boulangerie Dupont'],
  }
  it('échappe le titre, place le QR, les partenaires et rend les trois formats', () => {
    const svg = posterSvg(poster, 'square', 'clair')
    expect(svg).toContain('&lt;DU&gt;')
    expect(svg.match(/<rect x=/g)?.length).toBeGreaterThanOrEqual(2)
    expect(svg).toContain('Partenaires : Boulangerie Dupont')
    expect(svg).toContain('/inscription/K7M2QP')
    expect(posterSvg(poster, 'story', 'encre')).toContain('fill="#111111"/>')
    for (const f of ['square', 'story', 'a4'] as const)
      expect(posterPng(poster, f, 'clair').subarray(1, 4).toString()).toBe('PNG')
  })
})
