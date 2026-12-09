import { describe, expect, it } from 'vitest'
import { checkSchedule } from './check'
import { schedule } from './schedule'
import type { ScheduleInput } from './types'

const input: ScheduleInput = {
  days: [{ from: 540, to: 1320 }],
  courts: [{ id: 'P1' }, { id: 'P2', unavailable: [{ from: 900, to: 960 }] }],
  maxMatchesPerDay: 2,
  matches: [
    { id: 'a', teams: ['1', '2'], durationMin: 60, restMin: 30 },
    { id: 'b', teams: ['1', '3'], durationMin: 60, restMin: 30 },
    { id: 'c', teams: ['1', '4'], durationMin: 60, restMin: 30 },
    { id: 'f', teams: [], durationMin: 60, restMin: 30, after: ['a'] },
  ],
}

describe('contrôle d’un planning', () => {
  it('le planning du moteur ne déclenche aucune alerte… sauf la 3e rencontre de la paire 1', () => {
    const out = schedule(input)
    const kinds = checkSchedule(input, out.slots).map((a) => a.kind)
    expect(kinds).toEqual([])
    expect(out.violations.map((v) => v.matchId)).toEqual(['c'])
  })

  it('déplacement à la main : repos, piste, horaires, dépendance, indisponibilité', () => {
    const alerts = checkSchedule(input, [
      { matchId: 'a', courtId: 'P1', start: 540 },
      { matchId: 'b', courtId: 'P1', start: 590 },
      { matchId: 'c', courtId: 'P2', start: 1300 },
      { matchId: 'f', courtId: 'P2', start: 900 },
    ])
    const kinds = new Set(alerts.map((a) => `${a.matchId}:${a.kind}`))
    expect(kinds).toEqual(
      new Set([
        'b:COURT_OVERLAP',
        'b:REST',
        'c:OUTSIDE_HOURS',
        'c:MATCHES_PER_DAY',
        'f:UNAVAILABLE',
      ]),
    )
    expect(alerts.find((a) => a.kind === 'REST')?.message).toBe(
      'Repos de 0 min après le match de 9h00 (30 min requis)',
    )
  })

  it('dépendance non respectée', () => {
    const alerts = checkSchedule(input, [
      { matchId: 'a', courtId: 'P1', start: 540 },
      { matchId: 'f', courtId: 'P2', start: 610 },
    ])
    expect(alerts.map((a) => a.kind)).toEqual(['DEPENDENCY'])
  })
})
