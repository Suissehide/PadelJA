import { describe, expect, it } from 'vitest'
import { type ReviewMatch, review } from './review'

const m = (
  id: string,
  a: string,
  b: string,
  court: string,
  sched: string,
  start: string,
  end: string,
): ReviewMatch => ({
  id,
  label: id,
  eventLabel: 'P100 M',
  status: 'FINISHED',
  courtId: court,
  teamA: a,
  teamB: b,
  teamAId: a,
  teamBId: b,
  scheduledAt: `2027-02-13T${sched}:00Z`,
  startedAt: `2027-02-13T${start}:00Z`,
  finishedAt: `2027-02-13T${end}:00Z`,
  durationMin: 60,
  restMin: 30,
})

describe('bilan du tournoi (PJA-92)', () => {
  it('début et fin, attentes par paire, retards, occupation des pistes', () => {
    const r = review(
      [
        m('m1', 'A', 'B', 'P1', '09:00', '09:05', '10:00'),
        m('m2', 'C', 'D', 'P2', '09:00', '09:30', '10:30'),
        m('m3', 'A', 'C', 'P1', '11:00', '12:00', '13:00'),
        {
          ...m('m4', 'B', 'D', 'P2', '11:00', '11:00', '11:00'),
          status: 'WALKOVER',
          startedAt: null,
          finishedAt: null,
        },
      ],
      ['P1', 'P2'],
    )
    expect(r.planned).toEqual({
      start: '2027-02-13T09:00:00.000Z',
      end: '2027-02-13T12:00:00.000Z',
    })
    expect(r.real).toEqual({ start: '2027-02-13T09:05:00.000Z', end: '2027-02-13T13:00:00.000Z' })
    expect(r.matches).toEqual({ total: 4, played: 3, walkovers: 1, notPlayed: 0 })
    // A : 10:00 → 12:00 = 120 ; C : 10:30 → 12:00 = 90
    expect(r.waiting).toMatchObject({
      avgMin: 105,
      maxMin: 120,
      longest: [
        { team: 'A', min: 120 },
        { team: 'C', min: 90 },
      ],
    })
    expect(r.late).toMatchObject({ count: 2, avgMin: 45, worst: [{ min: 60 }, { min: 30 }] })
    expect(r.courts).toEqual([
      { courtId: 'P1', busyMin: 115, rate: 0.49 },
      { courtId: 'P2', busyMin: 60, rate: 0.26 },
    ])
  })
})
