import type { Interval } from './types'

/**
 * Disponibilités structurées d'une paire (PJA-118) : semaine type (lundi = 0, jusqu'à 3 créneaux par jour)
 * et exceptions datées (liste vide = journée indisponible). Heures « HH:MM ».
 */
export type AvailabilitySlot = { from: string; to: string }
export type Availability = {
  week: AvailabilitySlot[][]
  exceptions: { date: string; slots: AvailabilitySlot[] }[]
}

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return (h ?? 0) * 60 + (m ?? 0)
}
const hhmm = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

/** Créneaux disponibles un jour donné, en minutes depuis minuit. Semaine type vide : aucune contrainte (null). */
export function slotsOn(a: Availability | null, date: string): Interval[] | null {
  if (!a) return null
  const exception = a.exceptions.find((e) => e.date === date)
  if (!exception && a.week.every((d) => d.length === 0)) return null
  const weekday = (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7
  return (exception?.slots ?? a.week[weekday] ?? []).map((s) => ({
    from: minutes(s.from),
    to: s.to === '00:00' ? 1440 : minutes(s.to),
  }))
}

/** Indisponibilités pour le moteur de planning (`teamUnavailable`) : complément des créneaux, jour par jour. */
export function unavailableIntervals(
  a: Availability | null,
  startsOn: string,
  days: number,
): Interval[] {
  const out: Interval[] = []
  const d = new Date(`${startsOn}T12:00:00Z`)
  for (let i = 0; i < days; i++, d.setUTCDate(d.getUTCDate() + 1)) {
    const slots = slotsOn(a, d.toISOString().slice(0, 10))
    if (!slots) continue
    let cursor = 0
    for (const s of [...slots].sort((x, y) => x.from - y.from)) {
      if (s.from > cursor) out.push({ from: i * 1440 + cursor, to: i * 1440 + s.from })
      cursor = Math.max(cursor, s.to)
    }
    if (cursor < 1440) out.push({ from: i * 1440 + cursor, to: (i + 1) * 1440 })
  }
  return out
}

/** Créneaux communs aux deux paires ce jour-là (« 18:00-20:00 »), ou null si aucune n'a de contrainte. */
export function commonSlots(a: Availability | null, b: Availability | null, date: string) {
  const x = slotsOn(a, date)
  const y = slotsOn(b, date)
  if (!x && !y) return null
  const out: string[] = []
  for (const s of x ?? [{ from: 0, to: 1440 }])
    for (const t of y ?? [{ from: 0, to: 1440 }]) {
      const from = Math.max(s.from, t.from)
      const to = Math.min(s.to, t.to)
      if (from < to) out.push(`${hhmm(from)}-${hhmm(to % 1440 === 0 && to ? 0 : to)}`)
    }
  return out
}

const SLOT = /(\d{1,2})[:h](\d{2})?\s*-\s*(\d{1,2})[:h](\d{2})?/g
const pad = (h: string, m?: string) => `${h.padStart(2, '0')}:${m ?? '00'}`

/** Lecture d'une saisie libre « 18h-20h, 21:00-22:30 » (3 créneaux au plus). */
export function parseSlots(text: string): AvailabilitySlot[] {
  return [...text.matchAll(SLOT)]
    .slice(0, 3)
    .map(([, h1, m1, h2, m2]) => ({ from: pad(h1 ?? '0', m1), to: pad(h2 ?? '0', m2) }))
}

export const formatSlots = (slots: AvailabilitySlot[]) =>
  slots.map((s) => `${s.from}-${s.to}`).join(', ')

/** Minute depuis minuit du premier jour du tournoi pour une date et une heure « HH:MM ». */
export function tournamentMinute(startsOn: string, date: string, time: string) {
  const days = Math.round(
    (Date.parse(`${date}T12:00:00Z`) - Date.parse(`${startsOn}T12:00:00Z`)) / 86_400_000,
  )
  return days * 1440 + minutes(time)
}

/** Indisponibilités des pistes préparées avant le tournoi (PJA-119), en intervalles du moteur. */
export function closureIntervals(
  closures: readonly { courtId: string; date: string; from: string; to: string }[],
  startsOn: string,
) {
  return closures.map((c) => ({
    courtId: c.courtId,
    from: tournamentMinute(startsOn, c.date, c.from),
    to: tournamentMinute(startsOn, c.date, c.to),
  }))
}
