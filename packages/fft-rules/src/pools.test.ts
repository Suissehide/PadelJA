import { describe, expect, it } from 'vitest'
import { type PoolResult, poolCount, poolRounds, poolStandings, poolsToBracket } from './pools'

const win = (a: string, b: string, sets: [number, number][], winner = a): PoolResult<string> => ({
  a,
  b,
  winner,
  sets: sets.map(([x, y]) => ({ a: x, b: y })),
})

describe('poules', () => {
  it('nombre de poules de 3 et de 4', () => {
    expect([4, 5, 6, 7, 8, 9, 10, 12, 13, 16].map(poolCount)).toEqual([
      1, 1, 2, 2, 2, 3, 3, 3, 4, 4,
    ])
  })

  it('ordre des matchs : chaque paire joue à chaque tour en poule de 4, têtes de série au dernier tour', () => {
    const rounds = poolRounds(4)
    expect(rounds).toHaveLength(3)
    for (const round of rounds) expect(round.flat().sort()).toEqual([0, 1, 2, 3])
    expect(rounds[2]).toContainEqual([0, 1])
    expect(new Set(rounds.flat().map((m) => m.join('-'))).size).toBe(6)
    const three = poolRounds(3)
    expect(three.flat()).toHaveLength(3)
    expect(three[2]).toContainEqual([0, 1])
  })

  it('points FFT : victoire 2, défaite 1, W.O. −2, disqualification −1', () => {
    const s = poolStandings(
      ['A', 'B', 'C'],
      [
        win('A', 'B', [
          [6, 2],
          [6, 2],
        ]),
        { ...win('C', 'A', [], 'A'), outcome: 'WALKOVER' },
        { ...win('B', 'C', [[6, 0]], 'B'), outcome: 'DISQUALIFIED' },
      ],
      's',
    )
    expect(s.map((x) => [x.team, x.points])).toEqual([
      ['A', 4],
      ['B', 3],
      ['C', -3],
    ])
  })

  it('égalité à 2 : différence de sets', () => {
    const s = poolStandings(
      ['A', 'B', 'C'],
      [
        win('A', 'B', [
          [6, 4],
          [3, 6],
          [10, 8],
        ]),
        win('B', 'C', [
          [6, 1],
          [6, 1],
        ]),
        win('C', 'A', [
          [6, 4],
          [6, 4],
        ]),
      ],
      's',
    )
    // 3 paires à 3 points : sets A 2-3 (−1), B 3-2 (+1), C 2-2 (0)
    expect(s.map((x) => x.team)).toEqual(['B', 'C', 'A'])
  })

  it('égalité à 3 : sets égaux, départage aux jeux', () => {
    const s = poolStandings(
      ['A', 'B', 'C'],
      [
        win('A', 'B', [
          [6, 0],
          [6, 0],
        ]),
        win('B', 'C', [
          [6, 4],
          [6, 4],
        ]),
        win('C', 'A', [
          [6, 3],
          [6, 3],
        ]),
      ],
      's',
    )
    // Sets 0 partout ; jeux A +12 −6 = +6, B −12 +4 = −8, C −4 +6 = +2
    expect(s.map((x) => x.team)).toEqual(['A', 'C', 'B'])
  })

  it('égalité persistante : confrontation directe entre les seules paires à égalité', () => {
    // A, B, C à 5 points (2 victoires, 1 défaite) dans une poule de 4, D perd tout
    const results = [
      win('A', 'B', [
        [6, 4],
        [6, 4],
      ]),
      win('B', 'C', [
        [6, 4],
        [6, 4],
      ]),
      win('C', 'A', [
        [6, 4],
        [6, 4],
      ]),
      win('A', 'D', [
        [6, 0],
        [6, 0],
      ]),
      win('B', 'D', [
        [6, 0],
        [6, 0],
      ]),
      win('C', 'D', [
        [6, 1],
        [6, 0],
      ]),
    ]
    const s = poolStandings(['A', 'B', 'C', 'D'], results, 's')
    // Sur toute la poule : sets égaux (+2), jeux A +12, B +12, C +11 → C 3e ; A et B : A a battu B
    expect(s.map((x) => x.team)).toEqual(['A', 'B', 'C', 'D'])
    expect(s.some((x) => x.drawn)).toBe(false)
  })

  it('égalité parfaite : tirage au sort reproductible et signalé', () => {
    const results = [
      win('A', 'B', [
        [6, 4],
        [6, 4],
      ]),
      win('B', 'C', [
        [6, 4],
        [6, 4],
      ]),
      win('C', 'A', [
        [6, 4],
        [6, 4],
      ]),
    ]
    const one = poolStandings(['A', 'B', 'C'], results, 'g1')
    expect(poolStandings(['A', 'B', 'C'], results, 'g1')).toEqual(one)
    expect(one.every((x) => x.drawn)).toBe(true)
  })

  it('avant le premier match : ordre d’entrée, sans tirage', () => {
    const s = poolStandings(['A', 'B', 'C'], [], 's')
    expect(s.map((x) => x.team)).toEqual(['A', 'B', 'C'])
    expect(s.some((x) => x.drawn)).toBe(false)
  })

  it('sortie de poules : 1ers têtes de série, 2e jamais dans la moitié du 1er de sa poule', () => {
    const pools = ['ABCD', 'EFGH', 'IJKL', 'MNOP'].map((p) => p.split(''))
    const draw = poolsToBracket(pools, 2)
    expect(draw).toHaveLength(8)
    expect(draw[7]).toBe('A')
    expect(draw[0]).toBe('E')
    const half = (t: string) => (draw.indexOf(t) < 4 ? 0 : 1)
    for (const p of pools) expect(half(p[0] as string)).not.toBe(half(p[1] as string))
  })
})
