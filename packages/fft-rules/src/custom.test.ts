import { describe, expect, it } from 'vitest'
import { liveScore, type Side } from './live'
import { customFormat } from './rules'
import { validateScore } from './score'

const game = (s: Side): Side[] => [s, s, s, s]

describe('formats libres (PJA-110)', () => {
  it('meilleur des 5 sets à 4 jeux avec jeu décisif', () => {
    const f = customFormat({
      bestOf: 5,
      games: 4,
      tieBreak: true,
      superTieBreak: false,
      decidingPoint: true,
    })
    expect(f.sets).toBe(5)
    expect(
      validateScore(f, [
        { a: 4, b: 1 },
        { a: 4, b: 2 },
      ]).ok,
    ).toBe(false) // 2 sets ne suffisent pas
    expect(
      validateScore(f, [
        { a: 4, b: 1 },
        { a: 1, b: 4 },
        { a: 5, b: 4 },
        { a: 4, b: 2 },
      ]),
    ).toMatchObject({ ok: true, winner: 'a' })
    // 3 sets gagnés à 4-0 : 12 jeux pour a
    const live = liveScore(f, Array.from({ length: 12 }, () => game('a')).flat())
    expect(live.winner).toBe('a')
    expect(live.sets).toEqual([
      { a: 4, b: 0 },
      { a: 4, b: 0 },
      { a: 4, b: 0 },
    ])
  })

  it('set à l’avantage sans jeu décisif, 1 set', () => {
    const f = customFormat({
      bestOf: 1,
      games: 6,
      tieBreak: false,
      superTieBreak: true,
      decidingPoint: false,
    })
    expect(f.superTieBreak).toBe(false)
    expect(validateScore(f, [{ a: 8, b: 6 }]).ok).toBe(true)
    expect(validateScore(f, [{ a: 7, b: 6 }]).ok).toBe(false)
    // 6-6 : pas de jeu décisif, on continue à l'avantage
    const pts = [
      ...Array.from({ length: 6 }, () => [...game('a'), ...game('b')]).flat(),
      ...game('a'),
    ]
    const live = liveScore(f, pts)
    expect(live.mode).toBe('game')
    expect(live.sets).toEqual([{ a: 7, b: 6 }])
    expect(live.winner).toBeNull()
  })

  it('les formats FFT gardent leur comportement', () => {
    expect(
      validateScore('B2', [
        { a: 6, b: 4 },
        { a: 3, b: 6 },
        { a: 10, b: 8 },
      ]),
    ).toMatchObject({ ok: true })
    expect(
      validateScore('A1', [
        { a: 6, b: 4 },
        { a: 6, b: 4 },
      ]).ok,
    ).toBe(true)
  })
})
