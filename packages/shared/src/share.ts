import { z } from 'zod'
import type { PublicLive } from './schemas/schedule'

/** Partage en un geste (PJA-91) : ordre de jeu, poules, tableau ou un match, depuis la vue publique (mineurs masqués). */
export const shareKindSchema = z.enum(['schedule', 'pools', 'draw', 'match'])
export type ShareKind = z.infer<typeof shareKindSchema>

export const shareSchema = z.object({
  title: z.string(),
  lines: z.array(z.string()),
  /** Texte prêt pour WhatsApp (titres en *gras*) avec le lien de la page publique. */
  text: z.string(),
  url: z.string(),
  /** Chemin de l'image PNG sur l'API (à préfixer par l'URL de l'API). */
  imagePath: z.string(),
})
export type Share = z.infer<typeof shareSchema>

type Score = { a: number; b: number }[] | null
/** « 6-2 6-3 », vainqueur en premier. */
export function scoreText(score: Score, winnerIsA: boolean) {
  return (score ?? []).map((s) => (winnerIsA ? `${s.a}-${s.b}` : `${s.b}-${s.a}`)).join(' ')
}

function resultLine(m: {
  teamA: string | null
  teamB: string | null
  teamAId: string | null
  winnerId: string | null
  score: Score
  walkover: string | null
}) {
  const aWon = m.winnerId === m.teamAId
  const [w, l] = aWon ? [m.teamA, m.teamB] : [m.teamB, m.teamA]
  return `${w ?? '?'} bat ${l ?? '?'} ${m.walkover ? `(${m.walkover})` : scoreText(m.score, aWon)}`.trim()
}

const hour = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Europe/Paris',
      }).format(new Date(iso))
    : '--:--'

/** Lignes à partager ; `eventId` pour poules et tableau, `matchId` pour un match. */
export function shareLines(live: PublicLive, kind: ShareKind, eventId?: string, matchId?: string) {
  const event = live.events.find((e) => e.id === eventId) ?? live.events[0]
  const t = live.tournament.name
  if (kind === 'schedule') {
    const next = live.matches
      .filter(
        (m) =>
          m.status !== 'FINISHED' &&
          m.status !== 'WALKOVER' &&
          m.status !== 'NOT_PLAYED' &&
          m.scheduledAt,
      )
      .slice(0, 20)
    return {
      title: `${t} · ordre de jeu`,
      lines: next.length
        ? next.map(
            (m) =>
              `${hour(m.scheduledAt)}${m.court ? ` ${m.court}` : ''} · ${m.teamA ?? '?'} — ${m.teamB ?? '?'}`,
          )
        : ['Pas de match à venir'],
    }
  }
  if (kind === 'pools') {
    const pools = event?.pools?.pools ?? []
    const name = new Map(pools.flatMap((p) => p.teams.map((tm) => [tm.teamId, tm.label])))
    return {
      title: `${t} · ${event?.label ?? ''} · poules`,
      lines: !pools.length
        ? ['Poules pas encore publiées']
        : pools.flatMap((p) => [
            `*Poule ${p.name}*`,
            ...p.standings.map(
              (s) =>
                `${s.rank}. ${name.get(s.teamId) ?? '?'} · ${s.points} pt${s.points > 1 ? 's' : ''}`,
            ),
          ]),
    }
  }
  const all = live.events.flatMap((e) => [
    ...(e.draw?.matches ?? []).map((m) => ({ ...m, event: e.label, round: m.label })),
    ...(e.pools?.pools ?? []).flatMap((p) => {
      const name = new Map(p.teams.map((tm) => [tm.teamId, tm.label]))
      return p.matches.map((m) => ({
        ...m,
        teamA: name.get(m.teamAId) ?? null,
        teamB: name.get(m.teamBId) ?? null,
        event: e.label,
        round: `Poule ${p.name}`,
      }))
    }),
  ])
  if (kind === 'match') {
    const m = all.find((x) => x.id === matchId)
    if (!m) return { title: t, lines: ['Match introuvable'] }
    return {
      title: `${t} · ${m.event} · ${m.round}`,
      lines: [m.winnerId ? resultLine(m) : `${m.teamA ?? '?'} — ${m.teamB ?? '?'}`],
    }
  }
  const done = (event?.draw?.matches ?? []).filter((m) => m.winnerId && m.teamA && m.teamB)
  const places = event?.draw?.places ?? []
  return {
    title: `${t} · ${event?.label ?? ''} · tableau`,
    lines: [
      ...places
        .filter((p) => p.place <= 3)
        .map((p) => `${p.place === 1 ? '🏆' : `${p.place}e`} ${p.label}`),
      ...done.map((m) => `${m.label} · ${resultLine(m)}`),
    ]
      .slice(0, 30)
      .concat(done.length || places.length ? [] : ['Pas encore de résultat']),
  }
}

/** Texte WhatsApp : titre en gras, lignes, lien. */
export const shareText = (title: string, lines: string[], url: string) =>
  `*${title}*\n\n${lines.join('\n')}\n\n${url}`
