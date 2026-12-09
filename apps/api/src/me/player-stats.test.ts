import { describe, expect, it } from 'vitest'
import { type PlayedMatch, playerStats } from './player-stats'

const p = (licence: string) => ({ licence, name: `J${licence}` })
const m = (
  at: number,
  partner: string,
  opp: [string, string],
  sets: [number, number][],
): PlayedMatch => ({
  at,
  partners: [p(partner)],
  opponents: opp.map(p),
  sets: sets.map(([mine, theirs]) => ({ mine, theirs })),
  won: sets.filter(([a, b]) => a > b).length > sets.length / 2,
})

describe('statistiques de jeu (PJA-109)', () => {
  it('compte matchs, sets, jeux, séries, partenaires et adversaires', () => {
    const s = playerStats([
      m(
        1,
        '2',
        ['3', '4'],
        [
          [6, 4],
          [6, 3],
        ],
      ),
      m(
        2,
        '2',
        ['5', '6'],
        [
          [6, 4],
          [3, 6],
          [10, 8],
        ],
      ),
      m(
        3,
        '7',
        ['3', '4'],
        [
          [2, 6],
          [4, 6],
        ],
      ),
      m(
        4,
        '2',
        ['3', '4'],
        [
          [6, 7],
          [5, 7],
        ],
      ),
    ])
    expect(s.matches).toEqual({ won: 2, lost: 2 })
    expect(s.sets).toEqual({ won: 4, lost: 5 })
    expect(s.games).toEqual({ won: 48, lost: 51 })
    expect(s.streak).toBe(-2)
    expect(s.bestStreak).toBe(2)
    expect(s.form).toEqual(['D', 'D', 'V', 'V'])
    expect(s.bestPartner).toBe('J2')
    expect(s.partners[0]).toEqual({ licence: '2', name: 'J2', played: 3, won: 2 })
    expect(s.toughest).toEqual({ name: 'J3 / J4', played: 3, lost: 2 })
    expect(s.opponents.find((o) => o.licence === '3')).toEqual({
      licence: '3',
      name: 'J3',
      played: 3,
      won: 1,
    })
  })

  it('sans match : tout à zéro', () => {
    expect(playerStats([])).toMatchObject({
      matches: { won: 0, lost: 0 },
      bestPartner: null,
      toughest: null,
      form: [],
    })
  })
})
