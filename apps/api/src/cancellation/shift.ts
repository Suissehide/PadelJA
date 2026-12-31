const DAY = 86_400_000
const paris = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Paris',
  dateStyle: 'short',
  timeStyle: 'medium',
})
/** Décalage de Paris à cet instant, en millisecondes (1 h l'hiver, 2 h l'été). */
const offset = (d: Date) =>
  Date.parse(`${paris.format(d).replace(' ', 'T')}Z`) - Math.floor(d.getTime() / 1000) * 1000

export const daysBetween = (from: Date, to: Date) =>
  Math.round((to.getTime() - from.getTime()) / DAY)

/** Même heure à Paris, `days` jours plus tard, y compris au passage à l'heure d'été ou d'hiver. */
export function shiftParis(d: Date, days: number) {
  const moved = new Date(d.getTime() + days * DAY)
  return new Date(moved.getTime() + offset(d) - offset(moved))
}
