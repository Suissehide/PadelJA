import { describe, expect, it } from 'vitest'
import { checkSchedule } from './check'
import { type CurrentSlot, replan } from './replan'
import { schedule } from './schedule'
import type { ScheduleInput } from './types'

/** Journées générées (graine = numéro du cas) : planning initial, puis retards, forfaits et pistes fermées. */
const random = (seed: number) => {
  let a = seed * 7919 + 1
  return () => {
    a = (Math.imul(a, 1103515245) + 12345) & 0x7fffffff
    return a / 0x7fffffff
  }
}

/** Élimination directe de `n` paires, plus une épreuve de poules à 4 : dépendances et paires connues mêlées. */
function tournament(seed: number): ScheduleInput {
  const r = random(seed)
  const size = [8, 16][Math.floor(r() * 2)] as number
  const durationMin = [25, 45, 60, 75][Math.floor(r() * 4)] as number
  const restMin = [15, 30, 60][Math.floor(r() * 3)] as number
  const matches: ScheduleInput['matches'] = []
  let previous: string[] = []
  for (let round = 1, n = size / 2; n >= 1; round++, n /= 2) {
    const now: string[] = []
    for (let i = 0; i < n; i++) {
      const id = `t${round}.${i}`
      now.push(id)
      matches.push({
        id,
        teams: round === 1 ? [`a${2 * i}`, `a${2 * i + 1}`] : [],
        after: round === 1 ? [] : [previous[2 * i] as string, previous[2 * i + 1] as string],
        durationMin,
        restMin,
        final: n === 1,
      })
    }
    previous = now
  }
  for (const [i, [x, y]] of [
    [0, 3],
    [1, 2],
    [0, 2],
    [1, 3],
    [0, 1],
    [2, 3],
  ].entries())
    matches.push({ id: `p${i}`, teams: [`b${x}`, `b${y}`], after: [], durationMin, restMin })
  return {
    days: [
      { from: 480, to: 1380 },
      { from: 1440 + 480, to: 1440 + 1380 },
    ],
    courts: Array.from({ length: 2 + Math.floor(r() * 4) }, (_, i) => ({
      id: `P${i + 1}`,
      central: i === 0,
    })),
    matches,
  }
}

const CASES = Array.from({ length: 300 }, (_, k) => k)

describe('plannings générés', () => {
  it.each(CASES)('planning n° %i : aucune règle enfreinte, tous les matchs placés', (k) => {
    const input = tournament(k)
    const out = schedule(input)
    expect(out.violations).toEqual([])
    expect(out.slots).toHaveLength(input.matches.length)
    expect(checkSchedule(input, out.slots)).toEqual([])
  })

  it.each(CASES)('journée en retard n° %i : le recalcul reste jouable', (k) => {
    const r = random(k + 5000)
    const input = tournament(k)
    const plan = schedule(input).slots
    const first = Math.min(...plan.map((s) => s.start))
    const last = Math.max(...plan.filter((s) => s.start < 1440).map((s) => s.end))
    const now = Math.round(first + r() * (last - first))
    const byId = new Map(input.matches.map((m) => [m.id, m]))
    const state = new Map<string, CurrentSlot>()
    // Déroulé réel : chaque match part à l'heure ou en retard, dure plus ou moins, ou finit en W.O.
    const courtFree = new Map<string, number>()
    for (const s of plan) {
      const base = { matchId: s.matchId, courtId: s.courtId, start: s.start }
      const deps = (byId.get(s.matchId)?.after ?? []).map((d) => state.get(d))
      if (s.start > now || deps.some((d) => !d?.done)) {
        state.set(s.matchId, base)
        continue
      }
      const x = r()
      if (x < 0.1) {
        // W.O. ou score saisi sans passer par le lancement
        state.set(s.matchId, { ...base, done: true })
        continue
      }
      const startedAt = Math.max(s.start, courtFree.get(s.courtId) ?? 0) + Math.floor(r() * 15)
      const finishedAt = startedAt + Math.round((s.end - s.start) * (0.6 + r() * 1.2))
      if (x < 0.25 || startedAt > now) {
        state.set(s.matchId, base) // paire en retard : pas encore lancé
        continue
      }
      courtFree.set(s.courtId, finishedAt)
      state.set(s.matchId, {
        ...base,
        startedAt,
        ...(finishedAt <= now ? { finishedAt, done: true } : {}),
      })
    }
    const out = replan(input, [...state.values()], now)
    expect(out.slots).toHaveLength(input.matches.length)
    expect(out.violations.filter((v) => v.severity === 'error')).toEqual([])

    const open = out.slots.filter((s) => !state.get(s.matchId)?.done)
    for (const s of open) {
      const c = state.get(s.matchId)
      // Un match lancé ne bouge pas, un match à venir n'est jamais placé dans le passé
      if (c?.startedAt !== undefined) expect([s.courtId, s.start]).toEqual([c.courtId, c.startedAt])
      // … sauf s'il est resté dans son créneau en cours (le JAP n'a peut-être pas signalé le lancement)
      else if (s.start !== c?.start || s.end <= now) expect(s.start).toBeGreaterThanOrEqual(now)
    }
    // Les règles tiennent entre matchs à venir et matchs en cours, avec les durées réelles
    const real = {
      ...input,
      matches: input.matches
        .filter((m) => !(state.get(m.id)?.done && state.get(m.id)?.startedAt === undefined))
        .map((m) => {
          const c = state.get(m.id)
          const s = out.slots.find((x) => x.matchId === m.id)
          return c?.startedAt !== undefined && s ? { ...m, durationMin: s.end - s.start } : m
        }),
    }
    const waiting = new Set(
      open.filter((s) => state.get(s.matchId)?.startedAt === undefined).map((s) => s.matchId),
    )
    expect(checkSchedule(real, out.slots).filter((a) => waiting.has(a.matchId))).toEqual([])
    // Rien à annoncer pour un match terminé ou lancé
    for (const m of out.moves) expect(state.get(m.matchId)?.startedAt).toBeUndefined()
    for (const m of out.moves) expect(state.get(m.matchId)?.done).toBeFalsy()
  })
})
