import { describe, expect, it } from 'vitest'
import {
  applyWithdrawals,
  type LeagueMatch,
  leagueDates,
  leagueSchedule,
  leagueStandings,
  leagueWeeks,
} from './league'

const m = (
  a: string,
  b: string,
  sets: [number, number][] | null,
  forfeit?: string,
): LeagueMatch => ({
  id: `${a}${b}`,
  week: 1,
  a,
  b,
  sets: sets?.map(([x, y]) => ({ a: x, b: y })) ?? null,
  forfeit,
})

describe('ligues', () => {
  it('calendrier : 6 équipes sur 6 semaines, une rencontre par équipe et par semaine, aller puis retour', () => {
    const teams = ['A', 'B', 'C', 'D', 'E', 'F']
    const s = leagueSchedule(teams, 6)
    for (let w = 1; w <= 6; w++) {
      const ids = s.filter((x) => x.week === w).flatMap((x) => [x.a, x.b])
      expect(new Set(ids).size).toBe(6)
    }
    const first5 = new Set(s.filter((x) => x.week <= 5).map((x) => [x.a, x.b].sort().join()))
    expect(first5.size).toBe(15)
    // Semaine 6 : retour de la semaine 1, domicile inversé
    const w1 = s.filter((x) => x.week === 1)
    const w6 = s.filter((x) => x.week === 6)
    expect(w6.map((x) => [x.b, x.a])).toEqual(w1.map((x) => [x.a, x.b]))
  })

  it('cas 1 : points 3/1, puis différence de sets', () => {
    const r = leagueStandings(
      ['A', 'B', 'C'],
      [
        m('A', 'B', [
          [6, 4],
          [6, 4],
        ]),
        m('B', 'C', [
          [6, 1],
          [6, 1],
        ]),
        m('C', 'A', [
          [6, 3],
          [3, 6],
          [6, 4],
        ]),
      ],
    )
    // Chacun 1 V 1 D = 4 pts ; confrontation directe circulaire (3 chacun).
    // Sets : A +2-1 = +1, B -2+2 = 0, C -2+1 = -1 ; jeux : A +4-2 = +2, B -4+10 = +6, C -10+2 = -8.
    // Les sets départagent avant les jeux : A devant B malgré moins de jeux.
    expect(r.map((x) => [x.id, x.points, x.setDiff, x.gameDiff])).toEqual([
      ['A', 4, 1, 2],
      ['B', 4, 0, 6],
      ['C', 4, -1, -8],
    ])
  })

  it('cas 2 : la confrontation directe passe avant la différence de jeux', () => {
    const r = leagueStandings(
      ['A', 'B', 'C', 'D'],
      [
        m('A', 'B', [
          [7, 6],
          [7, 6],
        ]), // A bat B de peu
        m('B', 'C', [
          [6, 0],
          [6, 0],
        ]),
        m('A', 'D', [
          [4, 6],
          [4, 6],
        ]),
        m('B', 'D', [
          [6, 0],
          [6, 0],
        ]),
      ],
    )
    // A : 3+1 = 4 ; B : 1+3+3 = 7 ; D : 3+1 = 4 ; C : 1. A et D à 4 : D a battu A
    expect(r.map((x) => x.id)).toEqual(['B', 'D', 'A', 'C'])
  })

  it('cas 3 : forfait = 0 point pour le forfait, victoire 6-0 6-0 pour l’autre ; match non joué ignoré', () => {
    const r = leagueStandings(['A', 'B', 'C'], [m('A', 'B', null, 'B'), m('A', 'C', null)])
    expect(r[0]).toMatchObject({ id: 'A', points: 3, wins: 1, setDiff: 2, gameDiff: 12, played: 1 })
    expect(r.find((x) => x.id === 'B')).toMatchObject({ points: 0, losses: 1 })
    expect(r.find((x) => x.id === 'C')).toMatchObject({ played: 0, points: 0 })
  })
})

describe('règles de ligue (PJA-115)', () => {
  const teams = ['t1', 't2', 't3', 't4', 't5', 't6', 't7', 't8']
  it('8 équipes en aller-retour : 14 journées, 56 matchs, chaque rencontre deux fois', () => {
    const weeks = leagueWeeks(8, 2)
    expect(weeks).toBe(14)
    const ms = leagueSchedule(teams, weeks)
    expect(ms).toHaveLength(56)
    const t1t2 = ms.filter((m) => [m.a, m.b].sort().join() === 't1,t2')
    expect(t1t2.map((m) => m.a).sort()).toEqual(['t1', 't2'])
  })

  it('trêves sautées dans le calendrier', () => {
    expect(leagueDates('2027-01-07', 3, ['2027-01-14'])).toEqual([
      '2027-01-07',
      '2027-01-21',
      '2027-01-28',
    ])
  })

  it('barèmes et retrait', () => {
    const m = (id: string, a: string, b: string, sets: [number, number][] | null) => ({
      id,
      week: 1,
      a,
      b,
      sets: sets?.map(([x, y]) => ({ a: x, b: y })) ?? null,
    })
    const ms = [
      m('1', 'a', 'b', [
        [6, 0],
        [6, 0],
      ]),
      m('2', 'a', 'c', [
        [6, 4],
        [3, 6],
        [7, 5],
      ]),
      m('3', 'b', 'c', null),
    ]
    const pts = (scoring: Parameters<typeof leagueStandings>[2]) =>
      Object.fromEntries(leagueStandings(['a', 'b', 'c'], ms, scoring).map((s) => [s.id, s.points]))
    expect(pts('CLASSIC')).toEqual({ a: 6, b: 1, c: 1 })
    expect(pts('WIN')).toEqual({ a: 2, b: 0, c: 0 })
    expect(pts('BONUS')).toEqual({ a: 7, b: 1, c: 1 })
    expect(pts('SETS')).toEqual({ a: 4, b: 0, c: 1 })
    // c a joué 1 match sur 2 (la moitié) : son match restant est perdu par forfait
    expect(applyWithdrawals(ms, ['c']).find((x) => x.id === '3')?.forfeit).toBe('c')
    // b n'a joué qu'1 match sur 2... à égalité de moitié : forfait aussi ; une équipe sans match joué est retirée
    expect(applyWithdrawals([m('4', 'x', 'y', null), m('5', 'x', 'z', null)], ['x'])).toEqual([])
  })
})
