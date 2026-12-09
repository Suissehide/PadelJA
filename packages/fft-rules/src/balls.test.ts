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
    expect(estimateBallBoxes('P25', 3, 2, tmc8)).toBe(6)
    expect(estimateBallBoxes('P100', 3, 2, tmc8)).toBe(6 + 4)
    expect(estimateBallBoxes('P500', 3, 2, tmc8)).toBe(12)
    expect(estimateBallBoxes('P1000', 3, 2, [...tmc8, { section: null }])).toBe(13)
    expect(ballRule('P250').perMatch({ section: null })).toBe(false)
    expect(ballRule('P500').perMatch({ section: null })).toBe(true)
  })
})
