export type QueueMatch = {
  id: string
  teams: string[]
  status: string
  after: string[]
  restMin: number
  /** Horaire prévu, en minutes. */
  scheduledAt?: number | null
  /** Fin réelle, en minutes. */
  finishedAt?: number | null
}
export type QueueItem = { id: string; ready: boolean; reasons: string[] }

const DONE = new Set(['FINISHED', 'WALKOVER', 'NOT_PLAYED'])
const OPEN = new Set(['PENDING', 'READY', 'CALLED'])

/**
 * File de lancement : un match est prêt si ses deux paires sont pointées, ne jouent pas ailleurs, ont eu leur
 * repos minimum et si les matchs dont il dépend sont terminés. Tri : prêts d'abord, puis horaire prévu.
 */
export function launchQueue(matches: QueueMatch[], present: Set<string>, now: number): QueueItem[] {
  const byId = new Map(matches.map((m) => [m.id, m]))
  const playing = new Set(matches.filter((m) => m.status === 'IN_PROGRESS').flatMap((m) => m.teams))
  const lastEnd = new Map<string, number>()
  for (const m of matches)
    if (DONE.has(m.status) && m.finishedAt != null)
      for (const t of m.teams) lastEnd.set(t, Math.max(lastEnd.get(t) ?? -Infinity, m.finishedAt))

  return matches
    .filter((m) => OPEN.has(m.status))
    .map((m) => {
      const reasons: string[] = []
      if (m.teams.length < 2) reasons.push('Paires pas encore connues')
      if (m.after.some((a) => !DONE.has(byId.get(a)?.status ?? 'FINISHED')))
        reasons.push('Match précédent non terminé')
      for (const t of m.teams) {
        if (!present.has(t)) reasons.push('Paire non pointée')
        if (playing.has(t)) reasons.push('Paire en train de jouer')
        const end = lastEnd.get(t)
        if (end !== undefined && now < end + m.restMin)
          reasons.push(`Repos encore ${Math.ceil(end + m.restMin - now)} min`)
      }
      return {
        id: m.id,
        ready: !reasons.length,
        reasons: [...new Set(reasons)],
        at: m.scheduledAt ?? Infinity,
      }
    })
    .sort((a, b) => Number(b.ready) - Number(a.ready) || a.at - b.at)
    .map(({ at: _, ...item }) => item)
}
