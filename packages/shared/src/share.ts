import { z } from 'zod'
import {
  formatDateTime,
  formatOrdinal,
  type Locale,
  type MessageKey,
  translate,
  translateLabel,
  translatePlural,
  type Vars,
} from './i18n'
import { translateHidden } from './print'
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

function resultLine(
  locale: Locale,
  m: {
    teamA: string | null
    teamB: string | null
    teamAId: string | null
    winnerId: string | null
    score: Score
    walkover: string | null
  },
) {
  const aWon = m.winnerId === m.teamAId
  const [w, l] = aWon ? [m.teamA, m.teamB] : [m.teamB, m.teamA]
  return translate(locale, 'partage.bat', {
    winner: w ?? '?',
    loser: l ?? '?',
    score: m.walkover ? `(${translateLabel(locale, m.walkover)})` : scoreText(m.score, aWon),
  }).trim()
}

const hour = (locale: Locale, iso: string | null) =>
  iso ? formatDateTime(locale, iso, { hour: '2-digit', minute: '2-digit' }) : '--:--'

/** Titre et lignes à partager, dans la langue de celui qui partage. */
export function shareLines(
  live: PublicLive,
  kind: ShareKind,
  eventId?: string,
  matchId?: string,
  locale: Locale = 'fr',
) {
  const { title, lines } = linesOf(live, kind, eventId, matchId, locale)
  return { title, lines: lines.map((l) => translateHidden(locale, l)) }
}

/** Lignes à partager ; `eventId` pour poules et tableau, `matchId` pour un match. */
function linesOf(
  live: PublicLive,
  kind: ShareKind,
  eventId: string | undefined,
  matchId: string | undefined,
  locale: Locale,
) {
  const tr = (key: MessageKey, vars?: Vars) => translate(locale, key, vars)
  const label = (text: string) => translateLabel(locale, text)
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
      title: `${t} · ${tr('partage.ordreDeJeu')}`,
      lines: next.length
        ? next.map(
            (m) =>
              `${hour(locale, m.scheduledAt)}${m.court ? ` ${label(m.court)}` : ''} · ${m.teamA ?? '?'} — ${m.teamB ?? '?'}`,
          )
        : [tr('partage.pasDeMatch')],
    }
  }
  if (kind === 'pools') {
    const pools = event?.pools?.pools ?? []
    const name = new Map(pools.flatMap((p) => p.teams.map((tm) => [tm.teamId, tm.label])))
    return {
      title: `${t} · ${label(event?.label ?? '')} · ${tr('partage.poules')}`,
      lines: !pools.length
        ? [tr('partage.poulesPasPubliees')]
        : pools.flatMap((p) => [
            `*${tr('label.pool', { name: p.name })}*`,
            ...p.standings.map(
              (s) =>
                `${s.rank}. ${name.get(s.teamId) ?? '?'} · ${translatePlural(locale, 'partage.points', s.points)}`,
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
    if (!m) return { title: t, lines: [tr('partage.introuvable')] }
    return {
      title: `${t} · ${label(m.event)} · ${label(m.round)}`,
      lines: [m.winnerId ? resultLine(locale, m) : `${m.teamA ?? '?'} — ${m.teamB ?? '?'}`],
    }
  }
  const done = (event?.draw?.matches ?? []).filter((m) => m.winnerId && m.teamA && m.teamB)
  const places = event?.draw?.places ?? []
  return {
    title: `${t} · ${label(event?.label ?? '')} · ${tr('partage.tableau')}`,
    lines: [
      ...places
        .filter((p) => p.place <= 3)
        .map((p) => `${p.place === 1 ? '🏆' : formatOrdinal(locale, p.place)} ${p.label}`),
      ...done.map((m) => `${label(m.label)} · ${resultLine(locale, m)}`),
    ]
      .slice(0, 30)
      .concat(done.length || places.length ? [] : [tr('partage.pasDeResultat')]),
  }
}

/** Texte WhatsApp : titre en gras, lignes, lien. */
export const shareText = (title: string, lines: string[], url: string) =>
  `*${title}*\n\n${lines.join('\n')}\n\n${url}`
