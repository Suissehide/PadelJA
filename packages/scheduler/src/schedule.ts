import type { Interval, ScheduleInput, ScheduleOutput, Violation } from './types'

const overlaps = (a: Interval, b: Interval) => a.from < b.to && b.from < a.to

/** Premier instant ≥ ready où [t, t + d] tient dans une plage `days` sans toucher aucun bloc. */
function earliest(ready: number, d: number, blocks: Interval[], days: Interval[]): number | null {
  const candidates = [ready, ...blocks.map((b) => b.to), ...days.map((x) => x.from)]
    .filter((t) => t >= ready)
    .sort((a, b) => a - b)
  for (const t of candidates) {
    const slot = { from: t, to: t + d }
    if (!days.some((x) => x.from <= slot.from && slot.to <= x.to)) continue
    if (!blocks.some((b) => overlaps(b, slot))) return t
  }
  return null
}

/**
 * Programmation gloutonne : chaque match, dans l'ordre de priorité, prend le créneau le plus tôt sur la piste
 * qui le permet (repos des paires, dépendances, indisponibilités, matchs par jour). À égalité d'heure,
 * les finales vont sur le court central et les autres matchs le laissent libre.
 * ponytail: glouton sans réparation locale ; solveur exact prévu dans PJA-81 si les bancs d'essai le demandent.
 */
export function schedule(input: ScheduleInput): ScheduleOutput {
  const now = input.now ?? Number.NEGATIVE_INFINITY
  const byId = new Map(input.matches.map((m) => [m.id, m]))
  const placed = new Map<string, { courtId: string; start: number; end: number }>()
  const courtBusy = new Map(input.courts.map((c) => [c.id, [...(c.unavailable ?? [])]]))
  const teamBusy = new Map<string, Interval[]>()
  const teamDays = new Map<string, number[]>()
  const violations: Violation[] = []
  const dayOf = (t: number) => input.days.findIndex((x) => x.from <= t && t < x.to)

  const place = (id: string, courtId: string, start: number) => {
    const m = byId.get(id)
    if (!m) return
    const end = start + m.durationMin
    placed.set(id, { courtId, start, end })
    courtBusy.get(courtId)?.push({ from: start, to: end })
    for (const team of m.teams) {
      teamBusy.set(team, [...(teamBusy.get(team) ?? []), { from: start, to: end + m.restMin }])
      teamDays.set(team, [...(teamDays.get(team) ?? []), dayOf(start)])
    }
  }

  // 1. Matchs lancés ou verrouillés : à leur place, conflits signalés
  for (const m of input.matches) {
    if (!m.locked) continue
    const slot = { from: m.locked.start, to: m.locked.start + m.durationMin }
    if ((courtBusy.get(m.locked.courtId) ?? []).some((b) => overlaps(b, slot)))
      violations.push({
        kind: 'LOCKED_CONFLICT',
        matchId: m.id,
        severity: 'warning',
        message: 'Piste déjà occupée ou indisponible',
      })
    place(m.id, m.locked.courtId, m.locked.start)
  }

  // 2. Les autres, dans l'ordre (les dépendances d'abord)
  const pending = input.matches.filter((m) => !m.locked)
  const visiting = new Set<string>()
  const visit = (m: ScheduleInput['matches'][number]) => {
    if (placed.has(m.id) || visiting.has(m.id)) return
    visiting.add(m.id)
    let ready = now
    for (const dep of m.after ?? []) {
      const d = byId.get(dep)
      if (!d) {
        violations.push({
          kind: 'UNKNOWN_DEPENDENCY',
          matchId: m.id,
          severity: 'warning',
          message: `Match ${dep} inconnu`,
        })
        continue
      }
      visit(d)
      const p = placed.get(dep)
      if (!p) {
        violations.push({
          kind: 'NO_SLOT',
          matchId: m.id,
          severity: 'error',
          message: `Le match ${dep} n’a pas de créneau`,
        })
        return
      }
      ready = Math.max(ready, p.end + d.restMin)
    }
    const teamBlocks = m.teams.flatMap((t) => [
      // Le repos de ce match s'applique aussi avant le suivant de la paire
      ...(teamBusy.get(t) ?? []).map((b) => ({ from: b.from - m.restMin, to: b.to })),
      ...(input.teamUnavailable?.[t] ?? []),
    ])
    const days = input.days.filter(
      (_, i) =>
        !input.maxMatchesPerDay ||
        m.teams.every(
          (t) => (teamDays.get(t) ?? []).filter((d) => d === i).length < input.maxMatchesPerDay!,
        ),
    )
    let best: { courtId: string; start: number; score: number } | null = null
    for (const c of input.courts) {
      const start = earliest(
        ready,
        m.durationMin,
        [...(courtBusy.get(c.id) ?? []), ...teamBlocks],
        days,
      )
      if (start === null) continue
      // À heure égale : la finale préfère le central, les autres matchs l'évitent
      const score = start * 2 + (c.central ? (m.final ? 0 : 1) : m.final ? 1 : 0)
      if (!best || score < best.score) best = { courtId: c.id, start, score }
    }
    if (!best)
      violations.push({
        kind: 'NO_SLOT',
        matchId: m.id,
        severity: 'error',
        message: 'Aucun créneau dans les plages de jeu',
      })
    else place(m.id, best.courtId, best.start)
  }
  for (const m of pending) visit(m)

  const slots = input.matches.flatMap((m) => {
    const p = placed.get(m.id)
    return p ? [{ matchId: m.id, ...p }] : []
  })
  return {
    slots: slots.sort((a, b) => a.start - b.start || a.courtId.localeCompare(b.courtId)),
    end: slots.length ? Math.max(...slots.map((s) => s.end)) : null,
    violations,
  }
}
