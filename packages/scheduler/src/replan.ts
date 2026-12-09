import { schedule } from './schedule'
import type { ScheduleInput } from './types'

export type CurrentSlot = {
  matchId: string
  courtId: string
  start: number
  /** Match commencé (heure réelle de début) : jamais déplacé, sa fin est repoussée s'il dure plus que prévu. */
  startedAt?: number
  /** Créneau verrouillé par le JAP. */
  locked?: boolean
}
export type Move = {
  matchId: string
  from: CurrentSlot | null
  to: { courtId: string; start: number } | null
}

/**
 * Replanification en direct à l'instant `now` : les matchs lancés, verrouillés ou convoqués dans moins de
 * `freezeMin` minutes restent en place ; les autres sont recalculés (pistes fermées via `courts[].unavailable`).
 * Renvoie le nouveau planning et seulement les matchs déplacés (pour re-convoquer les paires touchées).
 */
export function replan(input: ScheduleInput, current: CurrentSlot[], now: number, freezeMin = 30) {
  const at = new Map(current.map((c) => [c.matchId, c]))
  const matches = input.matches.map((m) => {
    const c = at.get(m.id)
    if (!c) return m
    if (c.startedAt !== undefined) {
      // Match qui s'éternise : on garde 10 min de marge au-delà de maintenant
      const durationMin = Math.max(m.durationMin, now - c.startedAt + 10)
      return { ...m, durationMin, locked: { courtId: c.courtId, start: c.startedAt } }
    }
    if (c.locked || c.start < now + freezeMin)
      return { ...m, locked: { courtId: c.courtId, start: c.start } }
    return m
  })
  const out = schedule({ ...input, matches, now })
  const next = new Map(out.slots.map((s) => [s.matchId, s]))
  const moves: Move[] = input.matches.flatMap((m) => {
    const from = at.get(m.id) ?? null
    const to = next.get(m.id)
    if (from && to && from.courtId === to.courtId && from.start === to.start) return []
    if (!from && !to) return []
    return [{ matchId: m.id, from, to: to ? { courtId: to.courtId, start: to.start } : null }]
  })
  const teams = new Set(
    moves.flatMap((mv) => input.matches.find((m) => m.id === mv.matchId)?.teams ?? []),
  )
  return { ...out, moves, teams: [...teams] }
}
