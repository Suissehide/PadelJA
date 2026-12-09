import { describe, expect, it } from 'vitest'
import { schedule } from './schedule'
import type { ScheduleInput } from './types'

const day = { from: 9 * 60, to: 22 * 60 }
const m = (id: string, teams: string[], extra: Partial<ScheduleInput['matches'][number]> = {}) => ({
  id,
  teams,
  durationMin: 60,
  restMin: 30,
  ...extra,
})
const at = (out: ReturnType<typeof schedule>, id: string) => out.slots.find((s) => s.matchId === id)

describe('programmation', () => {
  it('matchs simultanés sur des pistes différentes, heure de fin', () => {
    const out = schedule({
      days: [day],
      courts: [{ id: 'P1' }, { id: 'P2' }],
      matches: [m('a', ['1', '2']), m('b', ['3', '4'])],
    })
    expect(out.slots.map((s) => [s.matchId, s.courtId, s.start])).toEqual([
      ['a', 'P1', 540],
      ['b', 'P2', 540],
    ])
    expect(out.end).toBe(600)
    expect(out.violations).toEqual([])
  })

  it('repos minimum entre deux matchs d’une même paire', () => {
    const out = schedule({
      days: [day],
      courts: [{ id: 'P1' }, { id: 'P2' }],
      matches: [m('a', ['1', '2']), m('b', ['1', '3'])],
    })
    expect(at(out, 'b')?.start).toBe(540 + 60 + 30)
  })

  it('dépendances : le tour suivant attend la fin et le repos du précédent', () => {
    const out = schedule({
      days: [day],
      courts: [{ id: 'P1' }, { id: 'P2' }],
      matches: [
        m('sf1', ['1', '2']),
        m('sf2', ['3', '4'], { durationMin: 90 }),
        m('f', [], { after: ['sf1', 'sf2'] }),
      ],
    })
    expect(at(out, 'f')?.start).toBe(540 + 90 + 30)
  })

  it('indisponibilités de piste et de paire', () => {
    const out = schedule({
      days: [day],
      courts: [{ id: 'P1', unavailable: [{ from: 540, to: 600 }] }],
      matches: [m('a', ['1', '2'])],
      teamUnavailable: { '2': [{ from: 600, to: 660 }] },
    })
    expect(at(out, 'a')?.start).toBe(660)
  })

  it('matchs par jour : le surplus passe au lendemain ; aucun créneau = violation', () => {
    const days = [day, { from: 24 * 60 + 540, to: 24 * 60 + 22 * 60 }]
    const out = schedule({
      days,
      courts: [{ id: 'P1' }],
      maxMatchesPerDay: 1,
      matches: [m('a', ['1', '2']), m('b', ['1', '3'])],
    })
    expect(at(out, 'b')?.start).toBe(24 * 60 + 540)
    const none = schedule({
      days: [{ from: 540, to: 580 }],
      courts: [{ id: 'P1' }],
      matches: [m('a', ['1', '2'])],
    })
    expect(none.violations[0]).toMatchObject({ kind: 'NO_SLOT', matchId: 'a', severity: 'error' })
    expect(none.end).toBeNull()
  })

  it('finale sur le court central, les autres le laissent libre', () => {
    const courts = [{ id: 'C', central: true }, { id: 'P1' }]
    const out = schedule({
      days: [day],
      courts,
      matches: [m('x', ['1', '2']), m('f', ['3', '4'], { final: true })],
    })
    expect(at(out, 'x')?.courtId).toBe('P1')
    expect(at(out, 'f')?.courtId).toBe('C')
  })

  it('incrémental : un match lancé ne bouge pas, rien de nouveau avant maintenant', () => {
    const out = schedule({
      days: [day],
      courts: [{ id: 'P1' }],
      now: 700,
      matches: [m('a', ['1', '2'], { locked: { courtId: 'P1', start: 680 } }), m('b', ['3', '4'])],
    })
    expect(at(out, 'a')?.start).toBe(680)
    expect(at(out, 'b')?.start).toBe(740)
  })

  it('48 paires, 12 poules de 4 puis tableau de 16 sur 6 pistes : < 300 ms, sans violation', () => {
    const matches: ScheduleInput['matches'] = []
    for (let p = 0; p < 12; p++)
      for (const [a, b] of [
        [0, 1],
        [2, 3],
        [0, 2],
        [1, 3],
        [0, 3],
        [1, 2],
      ])
        matches.push(
          m(`p${p}-${a}${b}`, [`t${p * 4 + a}`, `t${p * 4 + b}`], { durationMin: 45, restMin: 15 }),
        )
    const pools = matches.map((x) => x.id)
    for (let i = 0; i < 8; i++) matches.push(m(`r1-${i}`, [], { after: pools, durationMin: 60 }))
    for (let i = 0; i < 4; i++)
      matches.push(m(`r2-${i}`, [], { after: [`r1-${2 * i}`, `r1-${2 * i + 1}`] }))
    for (let i = 0; i < 2; i++)
      matches.push(m(`r3-${i}`, [], { after: [`r2-${2 * i}`, `r2-${2 * i + 1}`] }))
    matches.push(m('f', [], { after: ['r3-0', 'r3-1'], final: true }))
    const t0 = performance.now()
    const out = schedule({
      days: [day, { from: 24 * 60 + 540, to: 24 * 60 + 22 * 60 }],
      courts: Array.from({ length: 6 }, (_, i) => ({ id: `P${i + 1}`, central: i === 0 })),
      matches,
    })
    expect(performance.now() - t0).toBeLessThan(300)
    expect(out.violations).toEqual([])
    expect(out.slots).toHaveLength(matches.length)
    // Aucune piste occupée deux fois
    for (const a of out.slots)
      for (const b of out.slots)
        if (a !== b && a.courtId === b.courtId)
          expect(a.end <= b.start || b.end <= a.start).toBe(true)
  })
})
