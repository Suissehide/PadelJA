import { describe, expect, it } from 'vitest'
import { type DashboardMatch, dashboard } from './dashboard'

const at = (hhmm: string) => `2027-02-06T${hhmm}:00.000Z`
const m = (over: Partial<DashboardMatch>): DashboardMatch => ({
  eventId: 'e1',
  eventLabel: 'P100 M',
  status: 'PENDING',
  scheduledAt: null,
  startedAt: null,
  finishedAt: null,
  durationMin: 60,
  ...over,
})

describe('dashboard', () => {
  it('avancement, rythme, retard et fin estimée sur 2 pistes', () => {
    const matches = [
      m({
        status: 'FINISHED',
        scheduledAt: at('09:00'),
        startedAt: at('09:10'),
        finishedAt: at('10:00'),
      }),
      m({
        status: 'FINISHED',
        scheduledAt: at('09:00'),
        startedAt: at('09:20'),
        finishedAt: at('10:10'),
      }),
      m({ status: 'IN_PROGRESS', scheduledAt: at('10:00'), startedAt: at('10:15') }),
      m({ scheduledAt: at('11:00') }),
      m({ eventId: 'e2', eventLabel: 'P25 D', scheduledAt: at('11:00') }),
    ]
    const d = dashboard(matches, 2, new Date(at('10:30')), new Date(at('12:00')))
    expect(d).toMatchObject({ done: 2, total: 5, lastHour: 2, avgDelayMin: 15, avgDurationMin: 50 })
    expect(d.events).toEqual([
      { eventId: 'e1', label: 'P100 M', done: 2, total: 4 },
      { eventId: 'e2', label: 'P25 D', done: 0, total: 1 },
    ])
    // Prévu 12:00 + 15 min de retard = 12:15 ; capacité : 10:30 + (25 + 50 + 50) / 2 = 11:32
    expect(d.estimatedEnd).toBe(at('12:15'))
    expect(d.late).toBe(true)
  })

  it('tournoi fini : fin réelle, pas d’alerte', () => {
    const d = dashboard(
      [m({ status: 'FINISHED', startedAt: at('09:00'), finishedAt: at('09:45') })],
      4,
      new Date(at('18:00')),
      new Date(at('12:00')),
    )
    expect(d).toMatchObject({ estimatedEnd: at('09:45'), late: false, done: 1 })
  })
})
