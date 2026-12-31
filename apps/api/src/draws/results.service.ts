import { Injectable } from '@nestjs/common'
import {
  formatOrdinal,
  type Locale,
  translate,
  translateLabel,
  translatePlural,
} from '@padelja/shared'
import { loadEnv } from '../config/env'
import type { Match, Stage } from '../generated/prisma/client'
import { NotificationsService } from '../notifications/notifications.service'
import { shortWhen } from '../notifications/notifications.texts'
import { PrismaService } from '../prisma/prisma.service'
import { RankingService } from './ranking.service'
import { ScheduleService } from './schedule.service'

const OPEN = ['PENDING', 'READY', 'CALLED', 'IN_PROGRESS']
type Sets = { a: number; b: number }[] | null
type Result = Pick<Match, 'status' | 'winnerId'> & { score: unknown }
const same = (a: Result, b: Result) =>
  a.status === b.status &&
  a.winnerId === b.winnerId &&
  JSON.stringify(a.score) === JSON.stringify(b.score)
const isDone = (m: { status: string }) => m.status === 'FINISHED' || m.status === 'WALKOVER'

/**
 * Résultats annoncés aux joueurs (PJA-141) : score validé et suite du parcours à la fin de chaque match,
 * place finale et points quand l'épreuve est terminée.
 */
@Injectable()
export class ResultsService {
  private readonly appUrl = loadEnv().APP_URL

  constructor(
    private readonly prisma: PrismaService,
    private readonly schedule: ScheduleService,
    private readonly ranking: RankingService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Résultats de l'épreuve avant une action du JAP, à comparer après coup avec `changed`. */
  snapshot(eventId: string) {
    return this.prisma.match.findMany({ where: { stage: { eventId } }, include: { stage: true } })
  }

  /**
   * Annonce en tâche de fond tout ce que l'action a changé : le match lui-même, et les W.O. posés d'office
   * dans la suite du tableau (seul l'adversaire de la paire forfait est prévenu).
   */
  changed(tournamentId: string, eventId: string, before: Match[], matchId?: string) {
    this.notifications.background(async () => {
      const old = new Map(before.map((m) => [m.id, m]))
      const now = await this.snapshot(eventId)
      const news = now.filter((m) => {
        const o = old.get(m.id)
        return isDone(m) && (!o || !same(o, m))
      })
      if (news.length) {
        const view = await this.schedule.view(tournamentId, true)
        for (const m of news) {
          const o = old.get(m.id)
          await this.announce(
            tournamentId,
            view,
            now,
            m,
            !!o && isDone(o),
            m.id === matchId ? [m.teamAId, m.teamBId] : [m.winnerId],
          )
        }
      }
      if (now.some((m) => m.stage.type !== 'POOL') && !now.some((m) => OPEN.includes(m.status)))
        await this.final(tournamentId, eventId)
    })
  }

  private async announce(
    tournamentId: string,
    view: Awaited<ReturnType<ScheduleService['view']>>,
    all: (Match & { stage: Stage })[],
    match: Match & { stage: Stage },
    corrected: boolean,
    teams: (string | null)[],
  ) {
    const shown = view.matches.find((m) => m.id === match.id)
    const { code } = await this.prisma.tournament.findUniqueOrThrow({
      where: { id: tournamentId },
      select: { code: true },
    })
    const sets = match.score as Sets
    for (const teamId of teams) {
      if (!teamId) continue
      const asA = match.teamAId === teamId
      const won = match.winnerId === teamId
      const mine = (m: { teamAId: string | null; teamBId: string | null }) =>
        m.teamAId === teamId || m.teamBId === teamId
      const next = view.matches
        .filter((m) => m.eventId === match.stage.eventId && mine(m) && OPEN.includes(m.status))
        .sort((a, b) => (a.scheduledAt ?? 'z').localeCompare(b.scheduledAt ?? 'z'))[0]
      // Poules pas finies, ou tableau final pas encore rempli : la suite n'est pas connue
      const pools =
        match.stage.type === 'POOL' &&
        (all.some((m) => m.stage.type === 'POOL' && OPEN.includes(m.status)) ||
          !all.some((m) => m.stage.type !== 'POOL' && (m.teamAId || m.teamBId)))
      const convocation = await this.prisma.convocation.findFirst({
        where: { tournamentId, teamId },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      })
      await this.notifications.notify({
        tournamentId,
        teamId,
        type: 'RESULT',
        kind: corrected ? 'RESULT_CORRECTED' : 'RESULT',
        key: `result:${match.id}:${match.version}:${teamId}`,
        text: (locale) => {
          const score = sets?.map((s) => (asA ? `${s.a}-${s.b}` : `${s.b}-${s.a}`)).join(' ')
          const result =
            match.status === 'WALKOVER'
              ? translate(locale, won ? 'notif.result.wonWo' : 'notif.result.lostWo')
              : translate(locale, won ? 'notif.result.won' : 'notif.result.lost', { score })
          return {
            title: corrected ? translate(locale, 'notif.result.corrected', { result }) : result,
            body: [
              translate(locale, 'notif.result.against', {
                event: translateLabel(locale, shown?.eventLabel ?? ''),
                match: translateLabel(locale, shown?.label ?? ''),
                opponent: (asA ? shown?.teamB : shown?.teamA) ?? '',
              }),
              next
                ? translate(locale, 'notif.result.next', {
                    next: this.nextOf(locale, next, asSide(next, teamId)),
                  })
                : pools
                  ? translate(locale, 'notif.result.pools')
                  : won
                    ? null
                    : translate(locale, 'notif.result.over'),
            ]
              .filter(Boolean)
              .join(' '),
            url: convocation ? `${this.appUrl}/c/${convocation.id}` : `${this.appUrl}/t/${code}`,
            tag: `match:${match.id}`,
          }
        },
      })
    }
  }

  private nextOf(
    locale: Locale,
    next: { label: string; scheduledAt: string | null },
    opponent: string | null,
  ) {
    const what = [
      translateLabel(locale, next.label),
      next.scheduledAt ? shortWhen(locale, next.scheduledAt) : null,
    ]
      .filter(Boolean)
      .join(', ')
    return opponent ? translate(locale, 'notif.result.nextAgainst', { next: what, opponent }) : what
  }

  /** Tournoi passé à « Terminé » : place finale de chaque épreuve (poules seules comprises). */
  finished(tournamentId: string) {
    this.notifications.background(async () => {
      const events = await this.prisma.event.findMany({
        where: {
          tournamentId,
          stages: {
            some: { matches: { some: {} } },
            none: {
              matches: { some: { status: { in: ['PENDING', 'READY', 'CALLED', 'IN_PROGRESS'] } } },
            },
          },
        },
        select: { id: true },
      })
      for (const e of events) await this.final(tournamentId, e.id)
    })
  }

  /** Place finale et points FFT à chaque paire ; renvoyée seulement si une correction change la place. */
  private async final(tournamentId: string, eventId: string) {
    const [t, { events }] = await Promise.all([
      this.prisma.tournament.findUniqueOrThrow({ where: { id: tournamentId } }),
      this.ranking.ranking(tournamentId),
    ])
    const event = events.find((e) => e.eventId === eventId)
    for (const row of event?.rows ?? [])
      await this.notifications.notify({
        tournamentId,
        teamId: row.teamId,
        type: 'RESULT',
        kind: 'FINAL',
        key: `event-final:${eventId}:${row.teamId}:${row.from}-${row.to}`,
        text: (locale) => {
          const from = formatOrdinal(locale, row.from)
          const vars = { tournament: t.name, event: translateLabel(locale, event?.label ?? '') }
          return {
            title: translate(locale, 'notif.final.title', {
              place:
                row.from === row.to
                  ? from
                  : translate(locale, 'notif.final.range', {
                      from,
                      to: formatOrdinal(locale, row.to),
                    }),
            }),
            body: row.points
              ? translatePlural(locale, 'notif.final.points', row.points, vars)
              : translate(locale, 'notif.final.body', vars),
            url: `${this.appUrl}/podium/${t.code}?event=${eventId}`,
            button: translate(locale, 'notif.final.button'),
            tag: `final:${eventId}`,
          }
        },
      })
  }
}

const asSide = (
  m: { teamAId: string | null; teamA: string | null; teamB: string | null },
  teamId: string,
) => (m.teamAId === teamId ? m.teamB : m.teamA)
