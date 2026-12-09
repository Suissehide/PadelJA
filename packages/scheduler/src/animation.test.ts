import { describe, expect, it } from 'vitest'
import { type AnimationRound, type AnimationSetup, nextRound, standings } from './animation'

const players = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`)
const play = (setup: AnimationSetup, count: number, score = (court: number) => [16, 8 + court]) => {
  const rounds: AnimationRound[] = []
  for (let i = 0; i < count; i++) {
    const r = nextRound(setup, rounds)
    for (const m of r.matches) [m.scoreA, m.scoreB] = score(m.court) as [number, number]
    rounds.push(r)
  }
  return rounds
}

describe('animations', () => {
  it('americano 16 joueurs, 4 pistes, 8 rounds : jamais deux fois le même partenaire, tout le monde joue', () => {
    const setup: AnimationSetup = {
      format: 'AMERICANO',
      units: players(16),
      teams: false,
      courts: 4,
    }
    const t = performance.now()
    const rounds = play(setup, 8)
    expect(performance.now() - t).toBeLessThan(1000)
    const seen = new Set<string>()
    for (const r of rounds) {
      expect(r.matches).toHaveLength(4)
      expect(r.bye).toEqual([])
      const ids = r.matches.flatMap((m) => [...m.a, ...m.b])
      expect(new Set(ids).size).toBe(16)
      for (const m of r.matches)
        for (const side of [m.a, m.b]) {
          const key = [...side].sort().join('+')
          expect(seen.has(key)).toBe(false)
          seen.add(key)
        }
    }
  })

  it('americano 10 joueurs sur 2 pistes : repos tournant', () => {
    const rounds = play({ format: 'AMERICANO', units: players(10), teams: false, courts: 2 }, 5)
    const byes = rounds.flatMap((r) => r.bye)
    expect(rounds.every((r) => r.bye.length === 2 && r.matches.length === 2)).toBe(true)
    expect(new Set(byes).size).toBeGreaterThanOrEqual(8)
  })

  it('mexicano : groupes de niveau 1+4 contre 2+3 selon le classement', () => {
    const setup: AnimationSetup = { format: 'MEXICANO', units: players(8), teams: false, courts: 2 }
    const r1 = nextRound(setup, [])
    expect(r1.matches[0]).toMatchObject({ a: ['p1', 'p4'], b: ['p2', 'p3'] })
    r1.matches[0] = { ...r1.matches[0], scoreA: 5, scoreB: 19 } as (typeof r1.matches)[0]
    r1.matches[1] = { ...r1.matches[1], scoreA: 24, scoreB: 0 } as (typeof r1.matches)[1]
    const ranking = standings(setup.units, [r1]).map((s) => s.id)
    expect(ranking.slice(0, 2)).toEqual(['p5', 'p8'])
    const r2 = nextRound(setup, [r1])
    expect(r2.matches[0]?.a).toEqual([ranking[0], ranking[3]])
  })

  it('mix : rotation puis appariements par score', () => {
    const setup: AnimationSetup = {
      format: 'MIX',
      units: players(8),
      teams: false,
      courts: 2,
      mixRounds: 2,
    }
    const rounds = play(setup, 3)
    const ranking = standings(setup.units, rounds.slice(0, 2)).map((s) => s.id)
    expect(rounds[2]?.matches[0]?.a).toEqual([ranking[0], ranking[3]])
  })

  it('montante-descendante : gagnants montent, perdants descendent, partenaires séparés', () => {
    const setup: AnimationSetup = {
      format: 'MONTANTE',
      units: players(12),
      teams: false,
      courts: 3,
    }
    const r1 = nextRound(setup, [])
    expect(r1.matches.map((m) => [m.a, m.b])).toEqual([
      [
        ['p1', 'p2'],
        ['p3', 'p4'],
      ],
      [
        ['p5', 'p6'],
        ['p7', 'p8'],
      ],
      [
        ['p9', 'p10'],
        ['p11', 'p12'],
      ],
    ])
    expect(() => nextRound(setup, [r1])).toThrow('ROUND_NOT_FINISHED')
    for (const m of r1.matches) [m.scoreA, m.scoreB] = [3, 6] // l'équipe B gagne partout
    const r2 = nextRound(setup, [r1])
    // Piste 1 : gagnants de 1 et de 2 ; piste 3 : perdants de 2 et de 3
    expect(r2.matches[0]).toMatchObject({ a: ['p3', 'p7'], b: ['p4', 'p8'] })
    expect(r2.matches[2]).toMatchObject({ a: ['p5', 'p9'], b: ['p6', 'p10'] })
    expect(new Set(r2.matches.flatMap((m) => [...m.a, ...m.b])).size).toBe(12)
  })

  it('mode équipes : americano toutes rondes et mexicano 1re contre 2e', () => {
    const teams = ['A', 'B', 'C', 'D']
    const rounds = play({ format: 'AMERICANO', units: teams, teams: true, courts: 2 }, 3)
    const meetings = new Set(
      rounds.flatMap((r) => r.matches.map((m) => [m.a[0], m.b[0]].sort().join())),
    )
    expect(meetings.size).toBe(6)
    const mex = nextRound({ format: 'MEXICANO', units: teams, teams: true, courts: 2 }, [])
    expect(mex.matches.map((m) => [m.a, m.b])).toEqual([
      [['A'], ['B']],
      [['C'], ['D']],
    ])
  })
})
