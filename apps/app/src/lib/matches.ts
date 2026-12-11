import type { MatchStatus } from '@padelja/design-system'

const WAITING = new Set(['PENDING', 'READY'])

/** Statut d'affichage d'un match (PJ-Statut) : en jeu, appelé, en retard (+N MIN), terminé, forfait. */
export function lineStatus(
  m: { status: string; scheduledAt: string | null },
  now = Date.now(),
): { status: MatchStatus; label?: string } {
  if (m.status === 'IN_PROGRESS') return { status: 'direct' }
  if (m.status === 'CALLED') return { status: 'appele' }
  if (m.status === 'FINISHED') return { status: 'termine' }
  if (m.status === 'WALKOVER' || m.status === 'NOT_PLAYED') return { status: 'forfait' }
  const late = m.scheduledAt ? Math.round((now - Date.parse(m.scheduledAt)) / 60_000) : 0
  if (WAITING.has(m.status) && late >= 5) return { status: 'retard', label: `+${late} MIN` }
  return { status: 'attente' }
}

/** « Piste 3 » → « P3 ». */
export const shortCourt = (c: string) => c.replace(/^piste\s*/i, 'P')
