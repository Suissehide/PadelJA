/** Match vu par le tableau de bord : les champs de la vue planning suffisent. */
export type DashboardMatch = {
  eventId: string
  eventLabel: string
  status: string
  scheduledAt: string | null
  startedAt: string | null
  finishedAt: string | null
  durationMin: number
}

export type Dashboard = {
  events: { eventId: string; label: string; done: number; total: number }[]
  done: number
  total: number
  /** Matchs terminés dans la dernière heure. */
  lastHour: number
  /** Retard moyen au lancement (minutes, négatif = en avance). */
  avgDelayMin: number
  /** Durée réelle moyenne d'un match, ou durée prévue s'il n'y en a pas encore. */
  avgDurationMin: number
  /** Heure de fin estimée (ISO), null s'il ne reste rien et que rien n'a été joué. */
  estimatedEnd: string | null
  /** Fin estimée après l'heure limite du club. */
  late: boolean
}

const DONE = new Set(['FINISHED', 'WALKOVER', 'NOT_PLAYED'])
const min = (iso: string) => Date.parse(iso) / 60_000
const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0)

/**
 * Tableau de bord jour J (PJA-63). Fin estimée = la plus tardive de deux bornes :
 * le planning prévu décalé du retard moyen, et le reste à jouer réparti sur les pistes au rythme réel.
 */
// ponytail: estimation globale, pas par piste ni par contrainte de repos ; affiner si l'écart dépasse 30 min sur le tournoi pilote rejoué (PJA-32)
export function dashboard(
  matches: DashboardMatch[],
  courts: number,
  now: Date,
  dayEnd: Date,
): Dashboard {
  const byEvent = new Map<string, { eventId: string; label: string; done: number; total: number }>()
  for (const m of matches) {
    const e = byEvent.get(m.eventId) ?? {
      eventId: m.eventId,
      label: m.eventLabel,
      done: 0,
      total: 0,
    }
    e.total++
    if (DONE.has(m.status)) e.done++
    byEvent.set(m.eventId, e)
  }
  const nowMin = now.getTime() / 60_000
  const finished = matches.filter((m) => m.finishedAt)
  const durations = finished
    .filter((m) => m.startedAt && m.status === 'FINISHED')
    .map((m) => min(m.finishedAt as string) - min(m.startedAt as string))
  const avgDurationMin = Math.round(
    durations.length ? mean(durations) : mean(matches.map((m) => m.durationMin)),
  )
  const avgDelayMin = Math.round(
    mean(
      matches
        .filter((m) => m.startedAt && m.scheduledAt)
        .map((m) => min(m.startedAt as string) - min(m.scheduledAt as string)),
    ),
  )
  const left = matches.filter((m) => !DONE.has(m.status))
  let end: number | null = null
  if (left.length) {
    const planned = Math.max(
      ...left.map((m) => (m.scheduledAt ? min(m.scheduledAt) + m.durationMin : 0)),
    )
    // Match en cours : il lui reste en moyenne la moitié de sa durée
    const work = left.reduce(
      (s, m) => s + (m.status === 'IN_PROGRESS' ? avgDurationMin / 2 : avgDurationMin),
      0,
    )
    const capacity = nowMin + work / Math.max(1, courts)
    end = Math.max(planned ? planned + Math.max(0, avgDelayMin) : 0, capacity)
  } else if (finished.length) end = Math.max(...finished.map((m) => min(m.finishedAt as string)))
  return {
    events: [...byEvent.values()],
    done: matches.length - left.length,
    total: matches.length,
    lastHour: finished.filter((m) => min(m.finishedAt as string) > nowMin - 60).length,
    avgDelayMin,
    avgDurationMin,
    estimatedEnd: end === null ? null : new Date(Math.round(end) * 60_000).toISOString(),
    late: end !== null && left.length > 0 && end > dayEnd.getTime() / 60_000,
  }
}
