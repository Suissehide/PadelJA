import { describe, expect, it } from 'vitest'
import { podiumPng, podiumSvg } from './podium'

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
