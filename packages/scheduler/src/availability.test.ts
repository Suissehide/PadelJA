import { describe, expect, it } from 'vitest'
import {
  type Availability,
  closureIntervals,
  commonSlots,
  parseSlots,
  slotsOn,
  unavailableIntervals,
} from './availability'
import { schedule } from './schedule'

const week = (mon: string, sat: string) => [mon, '', '', '', '', sat, ''].map((d) => parseSlots(d))

describe('disponibilités des paires (PJA-118)', () => {
  // Samedi 6 février 2027 et dimanche 7
  const a: Availability = {
    week: week('', '09h-12h, 14:00-18:00'),
    exceptions: [{ date: '2027-02-07', slots: [] }],
  }
  const b: Availability = { week: week('', '10h-16h'), exceptions: [] }

  it('lit la saisie libre', () => {
    expect(parseSlots('18h-20h, 21:00-22:30')).toEqual([
      { from: '18:00', to: '20:00' },
      { from: '21:00', to: '22:30' },
    ])
  })

  it('semaine type, exception et absence de contrainte', () => {
    expect(slotsOn(a, '2027-02-06')).toEqual([
      { from: 540, to: 720 },
      { from: 840, to: 1080 },
    ])
    expect(slotsOn(a, '2027-02-07')).toEqual([])
    expect(slotsOn({ week: week('', ''), exceptions: [] }, '2027-02-06')).toBeNull()
  })

  it('indisponibilités pour le planning : complément des créneaux, journée entière en exception', () => {
    expect(unavailableIntervals(a, '2027-02-06', 2)).toEqual([
      { from: 0, to: 540 },
      { from: 720, to: 840 },
      { from: 1080, to: 1440 },
      { from: 1440, to: 2880 },
    ])
  })

  it('créneaux communs', () => {
    expect(commonSlots(a, b, '2027-02-06')).toEqual(['10:00-12:00', '14:00-16:00'])
    expect(commonSlots(a, null, '2027-02-07')).toEqual([])
    expect(commonSlots(null, null, '2027-02-07')).toBeNull()
  })
})

describe('indisponibilités des pistes (PJA-119)', () => {
  it('une piste fermée de 12 h à 14 h le 2e jour ne reçoit aucun match sur ce créneau', () => {
    const closed = closureIntervals(
      [{ courtId: 'c1', date: '2027-02-07', from: '12:00', to: '14:00' }],
      '2027-02-06',
    )
    expect(closed).toEqual([{ courtId: 'c1', from: 2160, to: 2280 }])
    const out = schedule({
      days: [{ from: 1440 + 600, to: 1440 + 1200 }],
      courts: [{ id: 'c1', unavailable: closed.map(({ from, to }) => ({ from, to })) }],
      matches: Array.from({ length: 8 }, (_, i) => ({
        id: `m${i}`,
        teams: [`a${i}`, `b${i}`],
        durationMin: 60,
        restMin: 0,
      })),
    })
    expect(out.slots.some((s) => s.start < 2280 && s.end > 2160)).toBe(false)
    expect(out.slots).toHaveLength(8)
  })
})
