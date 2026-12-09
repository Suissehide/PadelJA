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
export type QueueItem = {
  id: string
  ready: boolean
  reasons: string[]
  /** Attente de la paire qui attend le plus depuis la fin de son dernier match (null : pas encore jouée). */
  waitingMin: number | null
  /** Seul le repos manque (lancement possible après confirmation). */
  onlyRest: boolean
}

const DONE = new Set(['FINISHED', 'WALKOVER', 'NOT_PLAYED'])
const OPEN = new Set(['PENDING', 'READY', 'CALLED'])

/**
 * File de lancement : un match est prêt si ses deux paires sont pointées, ne jouent pas ailleurs, ont eu leur
 * repos minimum et si les matchs dont il dépend sont terminés. Tri : prêts d'abord, puis horaire prévu.
 */
export function launchQueue(matches: QueueMatch[], present: Set<string>, now: number): QueueItem[] {
  const byId = new Map(matches.map((m) => [m.id, m]))
  const playing = new Set(matches.filter((m) => m.status === 'IN_PROGRESS').flatMap((m) => m.teams))
  // Fin du dernier match de chaque paire et repos dû selon le format de ce match
  const last = new Map<string, { end: number; rest: number }>()
  for (const m of matches)
    if (DONE.has(m.status) && m.finishedAt != null)
      for (const t of m.teams)
        if (m.finishedAt > (last.get(t)?.end ?? -Infinity))
          last.set(t, { end: m.finishedAt, rest: m.restMin })

  return matches
    .filter((m) => OPEN.has(m.status))
    .map((m) => {
      const reasons: string[] = []
      let rest = false
      if (m.teams.length < 2) reasons.push('Paires pas encore connues')
      if (m.after.some((a) => !DONE.has(byId.get(a)?.status ?? 'FINISHED')))
        reasons.push('Match précédent non terminé')
      for (const t of m.teams) {
        if (!present.has(t)) reasons.push('Paire non pointée')
        if (playing.has(t)) reasons.push('Paire en train de jouer')
        const l = last.get(t)
        if (l && now < l.end + l.rest) {
          rest = true
          reasons.push(`Repos encore ${Math.ceil(l.end + l.rest - now)} min`)
        }
      }
      const ends = m.teams.flatMap((t) => {
        const l = last.get(t)
        return l ? [l.end] : []
      })
      const unique = [...new Set(reasons)]
      return {
        id: m.id,
        ready: !reasons.length,
        reasons: unique,
        waitingMin: ends.length ? Math.floor(now - Math.min(...ends)) : null,
        onlyRest: rest && unique.every((r) => r.startsWith('Repos')),
        at: m.scheduledAt ?? Infinity,
      }
    })
    .sort((a, b) => Number(b.ready) - Number(a.ready) || a.at - b.at)
    .map(({ at: _, ...item }) => item)
}
