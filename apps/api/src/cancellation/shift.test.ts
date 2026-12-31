import { expect, it } from 'vitest'
import { shiftParis } from './shift'

it('garde l’heure de Paris en passant à l’heure d’été, et au retour', () => {
  const winter = new Date('2027-03-20T17:00:00.000Z') // 18 h à Paris
  const summer = new Date('2027-04-03T16:00:00.000Z') // 18 h à Paris
  expect(shiftParis(winter, 14)).toEqual(summer)
  expect(shiftParis(summer, -14)).toEqual(winter)
  expect(shiftParis(winter, 2)).toEqual(new Date('2027-03-22T17:00:00.000Z'))
})
