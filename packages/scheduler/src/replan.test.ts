import { describe, expect, it } from 'vitest'
import { replan } from './replan'
import { schedule } from './schedule'
import type { ScheduleInput } from './types'

const m = (id: string, teams: string[], after?: string[]) => ({
  id,
  teams,
  durationMin: 60,
  restMin: 30,
  after,
})
const base: ScheduleInput = {
  days: [{ from: 540, to: 1320 }],
  courts: [{ id: 'P1' }, { id: 'P2' }],
  matches: [
    m('a', ['1', '2']),
    m('b', ['3', '4']),
    m('c', ['5', '6']),
    m('d', ['7', '8']),
    m('f', [], ['a', 'b']),
  ],
}
const initial = schedule(base).slots
// a, b : 9h-10h ; c, d : 10h-11h ; f : 11h (après a et b, pistes prises par c et d)

describe('replanification en direct', () => {
  it('retard de 40 min sur un match : seuls les matchs suivants bougent, paires concernées listées', () => {
    // À 10h25, a (commencé à 9h) n'est toujours pas fini ; c, d ont commencé à 10h
    const current = initial.map((s) => (s.matchId === 'f' ? s : { ...s, startedAt: s.start }))
    const r = replan(base, current, 625)
    expect(r.moves.map((x) => x.matchId)).toEqual(['f'])
    // a finit au plus tôt à 10h35 (10 min de marge) puis 30 min de repos
    expect(r.moves[0]?.to?.start).toBe(635 + 30)
    expect(r.teams).toEqual([])
  })

  it('piste fermée 1 h : les matchs non lancés passent sur l’autre piste ou plus tard', () => {
    const closed = {
      ...base,
      courts: [{ id: 'P1', unavailable: [{ from: 600, to: 660 }] }, { id: 'P2' }],
    }
    const current = initial.filter((s) => s.start === 540).map((s) => ({ ...s, startedAt: 540 }))
    const r = replan(closed, [...current, ...initial.filter((s) => s.start > 540)], 545)
    const moved = r.slots.filter((s) => s.courtId === 'P1' && s.start < 660 && s.start + 60 > 600)
    expect(moved).toEqual([])
    expect(r.violations).toEqual([])
    expect(r.teams.length).toBeGreaterThan(0)
  })

  it('aucun match convoqué dans moins de 30 min ne bouge ; un forfait libère un créneau', () => {
    const withoutC = { ...base, matches: base.matches.filter((x) => x.id !== 'c') }
    const r = replan(withoutC, initial, 580)
    // À 9h40, d (10h) est dans la fenêtre de 30 min : il ne bouge pas ; c (forfait) libère P1, f avance
    expect(r.moves.map((x) => [x.matchId, x.to])).toEqual([['f', { courtId: 'P1', start: 630 }]])
  })

  it('match terminé : sa piste est libre tout de suite, même des heures après', () => {
    const current = initial.map((s) =>
      s.start === 540 ? { ...s, startedAt: 540, finishedAt: 600, done: true } : s,
    )
    const r = replan(base, current, 640)
    // c et d, prévus à 10 h, sont dans leur créneau ; f reste à 11 h
    expect(r.moves).toEqual([])
    expect(r.violations).toEqual([])
  })

  it('W.O. sans lancement : jamais reprogrammé, la suite n’attend plus', () => {
    const current = initial.map((s) => (s.matchId === 'c' ? { ...s, done: true } : s))
    const r = replan(base, current, 545)
    expect(r.moves.some((m) => m.matchId === 'c')).toBe(false)
    expect(r.slots.find((s) => s.matchId === 'c')?.start).toBe(600)
  })

  it('créneau passé sans lancement : le match repart à partir de maintenant', () => {
    const r = replan(base, initial, 700)
    for (const s of r.slots) expect(s.start).toBeGreaterThanOrEqual(700)
  })
})
