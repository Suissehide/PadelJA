import { describe, expect, it } from 'vitest'
import { liveScore, type Side } from './live'
import { validateScore } from './score'

const games = (side: Side, n: number) => Array<Side>(n * 4).fill(side)
const seq = (...parts: Side[][]) => parts.flat()

describe('score point par point', () => {
  it('compte les points, l’avantage et le point décisif', () => {
    expect(liveScore('A1', ['a', 'a', 'b']).game).toEqual({ a: '30', b: '15' })
    const deuce: Side[] = ['a', 'a', 'a', 'b', 'b', 'b']
    expect(liveScore('A1', [...deuce, 'a']).game).toEqual({ a: 'AV', b: '40' })
    expect(liveScore('A1', [...deuce, 'a', 'b']).game).toEqual({ a: '40', b: '40' })
    // A2 : point décisif, 40-40 puis un point gagne le jeu
    expect(liveScore('A2', [...deuce, 'b']).sets).toEqual([{ a: 0, b: 1 }])
  })

  it('7-6 avec jeu décisif puis 6-4 : match fini et score valide', () => {
    // 5-5, 6-5, 6-6 puis jeu décisif 7-5
    const set1 = seq(
      games('a', 5),
      games('b', 5),
      games('a', 1),
      games('b', 1),
      ['b', 'b', 'b', 'b', 'b'],
      Array<Side>(7).fill('a'),
    )
    const r1 = liveScore('B1', set1)
    expect(r1.sets[0]).toEqual({ a: 7, b: 6, tbA: 7, tbB: 5 })
    const r = liveScore('B1', seq(set1, games('b', 4), games('a', 6)))
    expect(r.sets).toEqual([
      { a: 7, b: 6, tbA: 7, tbB: 5 },
      { a: 6, b: 4 },
    ])
    expect(r.winner).toBe('a')
    expect(validateScore('B1', r.sets)).toMatchObject({ ok: true, winner: 'a' })
  })

  it('super jeu décisif 10-8 au 3e set', () => {
    const r0 = liveScore('B1', seq(games('a', 6), games('b', 6)))
    expect(r0.mode).toBe('superTieBreak')
    const stb = seq(Array<Side>(8).fill('a'), Array<Side>(8).fill('b'), ['a', 'a'])
    const r = liveScore('B1', seq(games('a', 6), games('b', 6), stb))
    expect(r.sets[2]).toEqual({ a: 10, b: 8 })
    expect(r.winner).toBe('a')
    expect(validateScore('B1', r.sets)).toMatchObject({ ok: true })
  })
})
