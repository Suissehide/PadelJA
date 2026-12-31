import { describe, expect, it } from 'vitest'
import { ballRule, estimateBallBoxes } from './balls'

// TMC 8 : 4 quarts, 2 demies, finale, 3e place, 5-8 (×2), 5-6, 7-8
const tmc8 = [
  '1-8',
  '1-8',
  '1-8',
  '1-8',
  '1-4',
  '1-4',
  '1-2',
  '3-4',
  '5-8',
  '5-8',
  '5-6',
  '7-8',
].map((section) => ({ section }))

describe('balles neuves (PJA-93)', () => {
  it('par piste en P25, plus les demies, la finale et la 3e place en P100, chaque match dès P500', () => {
    expect(estimateBallBoxes({ category: 'P25' }, 3, 2, tmc8)).toBe(6)
    expect(estimateBallBoxes({ category: 'P100' }, 3, 2, tmc8)).toBe(6 + 4)
    expect(estimateBallBoxes({ category: 'P500' }, 3, 2, tmc8)).toBe(12)
    expect(estimateBallBoxes({ category: 'P1000' }, 3, 2, [...tmc8, { section: null }])).toBe(13)
    expect(ballRule({ category: 'P250' }).perMatch({ section: null })).toBe(false)
    expect(ballRule({ category: 'P500' }).perMatch({ section: null })).toBe(true)
  })

  it('rappel : chaque match du P500, dès les demies en P250, jamais par match chez les jeunes', () => {
    const asks = (category: string, ageGroup?: 'U14' | 'PLUS_45') =>
      tmc8.filter(ballRule({ category, ageGroup }).perMatch).map((m) => m.section)
    expect(asks('P500')).toHaveLength(tmc8.length)
    expect(asks('P250')).toEqual(['1-4', '1-4', '1-2', '3-4'])
    expect(asks('P250', 'PLUS_45')).toEqual(asks('P250'))
    expect(asks('P250', 'U14')).toEqual([])
    expect(asks('P50')).toEqual([])
    expect(ballRule({ category: 'P500' }).perMatch({ section: '9-16' })).toBe(false)
  })
})
