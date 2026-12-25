import type { ScheduleView } from '@padelja/shared'
import { tr } from './i18n'

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const clock = (min: number) =>
  `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

/**
 * Export « programmation horaire » (PJA-119) : matchs du jour par créneau, 6 par ligne,
 * case vide quand la paire n'est pas encore connue.
 */
export function timetableHtml(
  view: ScheduleView,
  plan: Map<string, { courtId: string; start: number }>,
  dayIndex: number,
  date: string,
) {
  const match = new Map(view.matches.map((m) => [m.id, m]))
  const court = new Map(view.courts.map((c) => [c.id, c.name]))
  const byStart = new Map<number, { matchId: string; courtId: string }[]>()
  for (const [matchId, p] of plan)
    if (Math.floor(p.start / 1440) === dayIndex)
      byStart.set(p.start, [...(byStart.get(p.start) ?? []), { matchId, courtId: p.courtId }])
  const team = (t: string | null) => (t ? esc(t) : '<span class="empty">&nbsp;</span>')
  const rows = [...byStart]
    .sort(([a], [b]) => a - b)
    .flatMap(([start, list]) => {
      const cells = list.map(({ matchId, courtId }) => {
        const m = match.get(matchId)
        return `<td><b>${esc(tr.label(court.get(courtId)))}</b> · ${esc(tr.label(m?.eventLabel))} ${esc(tr.label(m?.label))}<br>${team(m?.teamA ?? null)}<br>${team(m?.teamB ?? null)}</td>`
      })
      const lines: string[] = []
      for (let i = 0; i < cells.length; i += 6)
        lines.push(
          `<tr><th>${i ? '' : clock(start % 1440)}</th>${cells.slice(i, i + 6).join('')}${'<td class="none"></td>'.repeat(Math.max(0, 6 - cells.slice(i, i + 6).length))}</tr>`,
        )
      return lines
    })
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(tr('timetable.titre', { date }))}</title><style>
body{font-family:Helvetica,Arial,sans-serif;font-size:11px;margin:16px}
h1{font-size:18px;margin:0 0 8px}
table{border-collapse:collapse;width:100%;table-layout:fixed}
th{width:48px;text-align:left;vertical-align:top;padding:4px}
td{border:1px solid #111;padding:4px;vertical-align:top;height:52px}
td.none{border:none}
.empty{display:inline-block;width:90%;border-bottom:1px solid #999}
@page{size:landscape}
</style></head><body><h1>${esc(tr('timetable.titre', { date }))}</h1><table>${rows.join('')}</table></body></html>`
}
