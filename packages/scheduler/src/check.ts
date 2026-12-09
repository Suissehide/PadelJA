import type { Interval, ScheduleInput } from './types'

export type Placement = { matchId: string; courtId: string; start: number }
export type Alert = {
  kind:
    | 'OUTSIDE_HOURS'
    | 'COURT_OVERLAP'
    | 'REST'
    | 'MATCHES_PER_DAY'
    | 'DEPENDENCY'
    | 'UNAVAILABLE'
  matchId: string
  message: string
}

const overlaps = (a: Interval, b: Interval) => a.from < b.to && b.from < a.to
const hhmm = (min: number) => `${Math.floor(min / 60) % 24}h${String(min % 60).padStart(2, '0')}`

/** Contrôle d'un planning (déplacement à la main) : toutes les règles dures, en une passe. */
export function checkSchedule(input: ScheduleInput, placements: Placement[]): Alert[] {
  const byId = new Map(input.matches.map((m) => [m.id, m]))
  const at = new Map(placements.map((p) => [p.matchId, p]))
  const alerts: Alert[] = []
  const span = (p: Placement) => ({
    from: p.start,
    to: p.start + (byId.get(p.matchId)?.durationMin ?? 0),
  })
  const dayOf = (t: number) => input.days.findIndex((d) => d.from <= t && t < d.to)

  for (const p of placements) {
    const m = byId.get(p.matchId)
    if (!m) continue
    const s = span(p)
    if (!input.days.some((d) => d.from <= s.from && s.to <= d.to))
      alerts.push({ kind: 'OUTSIDE_HOURS', matchId: m.id, message: 'Hors des horaires du club' })
    const court = input.courts.find((c) => c.id === p.courtId)
    if ((court?.unavailable ?? []).some((u) => overlaps(u, s)))
      alerts.push({ kind: 'UNAVAILABLE', matchId: m.id, message: 'Piste indisponible' })
    for (const o of placements)
      if (o.matchId < p.matchId && o.courtId === p.courtId && overlaps(span(o), s))
        alerts.push({
          kind: 'COURT_OVERLAP',
          matchId: m.id,
          message: 'Piste déjà occupée par un autre match',
        })
    for (const dep of m.after ?? []) {
      const d = at.get(dep)
      const dm = byId.get(dep)
      if (d && dm && s.from < span(d).to + dm.restMin)
        alerts.push({
          kind: 'DEPENDENCY',
          matchId: m.id,
          message: `Avant la fin du match précédent (+ ${dm.restMin} min de repos)`,
        })
    }
    for (const team of m.teams) {
      if ((input.teamUnavailable?.[team] ?? []).some((u) => overlaps(u, s)))
        alerts.push({ kind: 'UNAVAILABLE', matchId: m.id, message: 'Paire indisponible' })
      const others = placements.filter((o) => o !== p && byId.get(o.matchId)?.teams.includes(team))
      for (const o of others) {
        const om = byId.get(o.matchId)
        if (!om || o.start > p.start) continue
        const gap = s.from - span(o).to
        if (gap < om.restMin)
          alerts.push({
            kind: 'REST',
            matchId: m.id,
            message: `Repos de ${Math.max(gap, 0)} min après le match de ${hhmm(o.start)} (${om.restMin} min requis)`,
          })
      }
      // Seuls les matchs au-delà du maximum (dans l'ordre de la journée) sont signalés
      const sameDay =
        others.filter((o) => dayOf(o.start) === dayOf(p.start) && o.start <= p.start).length + 1
      if (input.maxMatchesPerDay && sameDay > input.maxMatchesPerDay)
        alerts.push({
          kind: 'MATCHES_PER_DAY',
          matchId: m.id,
          message: `${sameDay} matchs dans la journée pour une paire`,
        })
    }
  }
  return alerts
}
