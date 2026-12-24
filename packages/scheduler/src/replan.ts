import { checkSchedule } from './check'
import { schedule } from './schedule'
import type { ScheduleInput } from './types'

export type CurrentSlot = {
  matchId: string
  courtId: string
  start: number
  /** Match commencé (heure réelle de début) : jamais déplacé, sa fin est repoussée s'il dure plus que prévu. */
  startedAt?: number
  /** Match terminé : sa piste est libre et ses paires reposent depuis cette heure. */
  finishedAt?: number
  /** Match tranché (joué, W.O., non disputé), même sans heure de fin connue : jamais reprogrammé. */
  done?: boolean
  /** Créneau verrouillé par le JAP. */
  locked?: boolean
}
export type Move = {
  matchId: string
  from: CurrentSlot | null
  to: { courtId: string; start: number } | null
}

/**
 * Replanification en direct à l'instant `now`. Restent en place : les matchs terminés, lancés, verrouillés
 * par le JAP, et ceux convoqués dans moins de `freezeMin` minutes tant que leur créneau est encore
 * jouable. Un match en retard (créneau passé sans lancement, piste ou paire encore occupée) est recalculé comme les autres
 * (pistes fermées via `courts[].unavailable`). Renvoie le nouveau planning et seulement les matchs déplacés
 * (pour re-convoquer les paires touchées).
 */
export function replan(input: ScheduleInput, current: CurrentSlot[], now: number, freezeMin = 30) {
  const at = new Map(current.map((c) => [c.matchId, c]))
  const isDone = (c?: CurrentSlot) => !!c && (c.done || c.finishedAt !== undefined)
  // W.O. ou score saisi sans lancement : ni piste occupée ni match à placer
  const gone = new Set(
    input.matches
      .filter((m) => {
        const c = at.get(m.id)
        return isDone(c) && c?.startedAt === undefined
      })
      .map((m) => m.id),
  )
  const base = input.matches
    .filter((m) => !gone.has(m.id))
    .map((m) => {
      const c = at.get(m.id)
      const after = m.after?.filter((d) => !gone.has(d))
      if (c?.startedAt === undefined) return { ...m, after }
      const end = isDone(c)
        ? Math.min(c.finishedAt ?? c.startedAt + m.durationMin, now)
        : // Match qui s'éternise : on garde 10 min de marge au-delà de maintenant
          Math.max(c.startedAt + m.durationMin, now + 10)
      return {
        ...m,
        after,
        durationMin: Math.max(1, end - c.startedAt),
        locked: { courtId: c.courtId, start: c.startedAt },
      }
    })

  // Créneaux gardés, du plus proche au plus lointain, tant qu'ils tiennent avec ceux déjà gardés
  const context = { ...input, matches: base, maxMatchesPerDay: undefined }
  const fixed = base.flatMap((m) =>
    m.locked ? [{ matchId: m.id, courtId: m.locked.courtId, start: m.locked.start }] : [],
  )
  const waiting = new Set(base.filter((m) => !m.locked).map((m) => m.id))
  const duration = new Map(base.map((m) => [m.id, m.durationMin]))
  const candidates = current
    .filter(
      (c) =>
        waiting.has(c.matchId) &&
        // Créneau en cours sans lancement signalé : le match se joue peut-être, on ne le déplace pas
        c.start + (duration.get(c.matchId) ?? 0) > now &&
        (c.locked || c.start < now + freezeMin),
    )
    .sort((x, y) => Number(y.locked ?? false) - Number(x.locked ?? false) || x.start - y.start)
  const kept = new Set<string>()
  let alerts = checkSchedule(context, fixed).length
  for (const { matchId, courtId, start, locked } of candidates) {
    const next = [...fixed, { matchId, courtId, start }]
    const count = checkSchedule(context, next).length
    const pendingBefore = base
      .find((m) => m.id === matchId)
      ?.after?.some((d) => waiting.has(d) && !kept.has(d))
    // Verrou du JAP : respecté même s'il enfreint une règle, l'alerte reste affichée
    if (!locked && (count > alerts || pendingBefore)) continue
    fixed.push({ matchId, courtId, start })
    kept.add(matchId)
    alerts = count
  }
  const matches = base.map((m) => {
    const c = at.get(m.id)
    return c && kept.has(m.id) ? { ...m, locked: { courtId: c.courtId, start: c.start } } : m
  })

  const out = schedule({ ...input, matches, now })
  // Matchs tranchés sans lancement : ils gardent leur créneau d'origine à l'affichage
  const slots = [
    ...out.slots,
    ...current
      .filter((c) => gone.has(c.matchId))
      .map((c) => ({ matchId: c.matchId, courtId: c.courtId, start: c.start, end: c.start })),
  ].sort((a, b) => a.start - b.start || a.courtId.localeCompare(b.courtId))
  const next = new Map(slots.map((s) => [s.matchId, s]))
  const moves: Move[] = input.matches.flatMap((m) => {
    const from = at.get(m.id) ?? null
    const to = next.get(m.id)
    if (isDone(from ?? undefined) || from?.startedAt !== undefined) return []
    if (from && to && from.courtId === to.courtId && from.start === to.start) return []
    if (!from && !to) return []
    return [{ matchId: m.id, from, to: to ? { courtId: to.courtId, start: to.start } : null }]
  })
  const teams = new Set(
    moves.flatMap((mv) => input.matches.find((m) => m.id === mv.matchId)?.teams ?? []),
  )
  return { ...out, slots, moves, teams: [...teams] }
}
