import { describe, expect, it } from 'vitest'
import { validateScore } from './score'
import type { MatchFormatCode } from './types'

const sets = (...s: [number, number][]) => s.map(([a, b]) => ({ a, b }))
const ok = (code: MatchFormatCode, ...s: [number, number][]) => validateScore(code, sets(...s))

describe('contrôle du score', () => {
  it('A1/A2 : 2 sets gagnants à 6 jeux, 7-5 et 7-6', () => {
    for (const code of ['A1', 'A2'] as const) {
      expect(ok(code, [6, 4], [6, 3])).toMatchObject({ ok: true, winner: 'a' })
      expect(ok(code, [6, 4], [5, 7], [6, 7])).toMatchObject({ ok: true, winner: 'b' })
      expect(ok(code, [7, 5], [7, 6])).toMatchObject({ ok: true })
      expect(ok(code, [6, 5], [6, 3]).ok).toBe(false)
      expect(ok(code, [8, 6], [6, 3]).ok).toBe(false)
      expect(ok(code, [6, 4]).ok).toBe(false)
      expect(ok(code, [6, 4], [6, 4], [6, 4]).ok).toBe(false)
    }
  })

  it('B et C : super jeu décisif à 10 au 3e set, compté 1-0 au classement de poule', () => {
    expect(ok('B2', [6, 4], [4, 6], [10, 8])).toMatchObject({
      ok: true,
      winner: 'a',
      rankingSets: [
        { a: 6, b: 4 },
        { a: 4, b: 6 },
        { a: 1, b: 0 },
      ],
    })
    expect(ok('B1', [6, 4], [4, 6], [12, 10]).ok).toBe(true)
    expect(ok('B1', [6, 4], [4, 6], [10, 9]).ok).toBe(false)
    expect(ok('B1', [6, 4], [4, 6], [13, 10]).ok).toBe(false)
    expect(ok('C2', [4, 2], [5, 4])).toMatchObject({ ok: true })
    expect(ok('C1', [4, 3], [4, 1]).ok).toBe(false)
    expect(ok('C1', [5, 3], [2, 4], [7, 10])).toMatchObject({ ok: true, winner: 'b' })
  })

  it('D : 1 set à 9 jeux, jeu décisif à 8-8 ; F : 1 set à 4 jeux, jeu décisif à 3-3', () => {
    expect(ok('D1', [9, 7])).toMatchObject({ ok: true })
    expect(ok('D2', [8, 9])).toMatchObject({ ok: true, winner: 'b' })
    expect(ok('D1', [9, 8], [6, 1]).ok).toBe(false)
    expect(ok('D1', [10, 8]).ok).toBe(false)
    expect(ok('F', [4, 2])).toMatchObject({ ok: true })
    expect(ok('F', [4, 3])).toMatchObject({ ok: true })
    expect(ok('F', [5, 3]).ok).toBe(false)
  })

  it('E : un super jeu décisif à 10 points', () => {
    expect(ok('E', [10, 6])).toMatchObject({ ok: true, winner: 'a' })
    expect(ok('E', [9, 7]).ok).toBe(false)
  })

  it('jeu décisif détaillé : cohérent avec le set', () => {
    expect(
      validateScore('A1', [
        { a: 7, b: 6, tbA: 7, tbB: 5 },
        { a: 6, b: 0 },
      ]).ok,
    ).toBe(true)
    expect(
      validateScore('A1', [
        { a: 7, b: 6, tbA: 5, tbB: 7 },
        { a: 6, b: 0 },
      ]).ok,
    ).toBe(false)
    expect(
      validateScore('A1', [
        { a: 7, b: 6, tbA: 7, tbB: 6 },
        { a: 6, b: 0 },
      ]).ok,
    ).toBe(false)
  })
})
