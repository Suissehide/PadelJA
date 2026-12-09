/** Match vu par le bilan : champs de la vue planning. */
export type ReviewMatch = {
  id: string
  label: string
  eventLabel: string
  status: string
  courtId: string | null
  teamA: string | null
  teamB: string | null
  teamAId: string | null
  teamBId: string | null
  scheduledAt: string | null
  startedAt: string | null
  finishedAt: string | null
  durationMin: number
  restMin: number
}

export type Review = {
  planned: { start: string | null; end: string | null }
  real: { start: string | null; end: string | null }
  matches: { total: number; played: number; walkovers: number; notPlayed: number }
  /** Attente entre deux matchs d'une même paire (fin du précédent → début du suivant), en minutes. */
  waiting: { avgMin: number; maxMin: number; longest: { team: string; min: number }[] }
  /** Lancés plus de 10 min après l'heure prévue. */
  late: { count: number; avgMin: number; worst: { label: string; min: number }[] }
  /** Occupation de chaque piste entre le premier lancement et la dernière fin. */
  courts: { courtId: string; busyMin: number; rate: number }[]
}

const t = (iso: string) => Date.parse(iso) / 60_000
const iso = (m: number) => new Date(m * 60_000).toISOString()
const avg = (xs: number[]) =>
  xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0

/** Bilan du tournoi (PJA-92), recalculé à la demande depuis les horodatages : rien à faire à la clôture. */
export function review(matches: ReviewMatch[], courtIds: string[]): Review {
  const scheduled = matches.filter((m) => m.scheduledAt)
  const started = matches.filter((m) => m.startedAt)
  const finished = started.filter((m) => m.finishedAt)
  const extent = (xs: number[], f: (x: number[]) => number) => (xs.length ? iso(f(xs)) : null)
  const realStart = started.length
    ? Math.min(...started.map((m) => t(m.startedAt as string)))
    : null
  const realEnd = finished.length
    ? Math.max(...finished.map((m) => t(m.finishedAt as string)))
    : null

  // Attentes par paire, dans l'ordre réel de jeu
  const byTeam = new Map<string, { name: string; slots: [number, number][] }>()
  for (const m of finished)
    for (const [id, name] of [
      [m.teamAId, m.teamA],
      [m.teamBId, m.teamB],
    ] as const) {
      if (!id) continue
      const e = byTeam.get(id) ?? { name: name ?? '?', slots: [] }
      e.slots.push([t(m.startedAt as string), t(m.finishedAt as string)])
      byTeam.set(id, e)
    }
  const waits: { team: string; min: number }[] = []
  for (const { name, slots } of byTeam.values()) {
    slots.sort((a, b) => a[0] - b[0])
    for (let i = 1; i < slots.length; i++)
      waits.push({
        team: name,
        min: Math.max(
          0,
          Math.round((slots[i] as [number, number])[0] - (slots[i - 1] as [number, number])[1]),
        ),
      })
  }

  const delays = started
    .filter((m) => m.scheduledAt)
    .map((m) => ({
      label: `${m.eventLabel} · ${m.label}`,
      min: Math.round(t(m.startedAt as string) - t(m.scheduledAt as string)),
    }))
    .filter((d) => d.min > 10)

  const span = realStart !== null && realEnd !== null ? realEnd - realStart : 0
  return {
    planned: {
      start: extent(
        scheduled.map((m) => t(m.scheduledAt as string)),
        (x) => Math.min(...x),
      ),
      end: extent(
        scheduled.map((m) => t(m.scheduledAt as string) + m.durationMin),
        (x) => Math.max(...x),
      ),
    },
    real: {
      start: realStart === null ? null : iso(realStart),
      end: realEnd === null ? null : iso(realEnd),
    },
    matches: {
      total: matches.length,
      played: matches.filter((m) => m.status === 'FINISHED').length,
      walkovers: matches.filter((m) => m.status === 'WALKOVER').length,
      notPlayed: matches.filter((m) => m.status === 'NOT_PLAYED').length,
    },
    waiting: {
      avgMin: avg(waits.map((w) => w.min)),
      maxMin: Math.max(0, ...waits.map((w) => w.min)),
      longest: [...waits].sort((a, b) => b.min - a.min).slice(0, 5),
    },
    late: {
      count: delays.length,
      avgMin: avg(delays.map((d) => d.min)),
      worst: [...delays].sort((a, b) => b.min - a.min).slice(0, 5),
    },
    courts: courtIds.map((courtId) => {
      const busyMin = Math.round(
        finished
          .filter((m) => m.courtId === courtId)
          .reduce((s, m) => s + t(m.finishedAt as string) - t(m.startedAt as string), 0),
      )
      return { courtId, busyMin, rate: span ? Math.round((busyMin / span) * 100) / 100 : 0 }
    }),
  }
}
