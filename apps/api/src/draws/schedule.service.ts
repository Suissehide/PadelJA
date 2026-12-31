import { Injectable, NotFoundException } from '@nestjs/common'
import {
  type AgeGroup,
  ballRule,
  drawTemplate,
  getMatchFormat,
  type MatchFormatCode,
  minRest,
  roundLabel,
  type Source,
} from '@padelja/fft-rules'
import type { AvailabilitySlots, CourtClosure, ScheduleMatch } from '@padelja/shared'
import { printName, translate, translateLabel } from '@padelja/shared'
import { loadEnv } from '../config/env'
import { Prisma } from '../generated/prisma/client'
import { LiveGateway } from '../live/live.gateway'
import { NotificationsService } from '../notifications/notifications.service'
import { respondFrom, whenWhere } from '../notifications/notifications.texts'
import { PrismaService } from '../prisma/prisma.service'
import { type BracketLayout, templateKeys } from './brackets.service'
import { formatOf } from './match-formats'
import { ORDER_STEP } from './pool-tables'

const GENDER = { MEN: 'M', WOMEN: 'D', MIXED: 'X' } as const
const day = (d: Date) => d.toISOString().slice(0, 10)

/** Données du planning (toutes épreuves) : le calcul se fait côté app avec @padelja/scheduler, hors ligne. */
@Injectable()
export class ScheduleService {
  private readonly env = loadEnv()

  constructor(
    private readonly prisma: PrismaService,
    private readonly live: LiveGateway,
    private readonly notifications: NotificationsService,
  ) {}

  /** `pub` : noms de la vue publique (mineurs et joueurs masqués). */
  async view(tournamentId: string, pub = false) {
    const t = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        courts: { where: { active: true }, orderBy: { position: 'asc' } },
        events: {
          orderBy: { createdAt: 'asc' },
          include: { stages: { orderBy: { position: 'asc' }, include: { matches: true } } },
        },
      },
    })
    if (!t) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Tournoi introuvable' })
    const teamIds = t.events.flatMap((e) =>
      e.stages.flatMap((s) => s.matches.flatMap((m) => [m.teamAId, m.teamBId])),
    )
    const teams = await this.prisma.team.findMany({
      where: { id: { in: teamIds.filter((x): x is string => !!x) } },
      include: { members: { include: { player: true }, orderBy: { position: 'asc' } } },
    })
    const name = new Map(
      teams.map((tm) => [tm.id, tm.members.map((m) => printName(m.player, pub)).join(' / ')]),
    )

    // Durées réelles par format, sur les matchs joués du tournoi (W.O. exclus)
    const played = new Map<string, number[]>()
    for (const e of t.events)
      for (const st of e.stages)
        for (const m of st.matches)
          if (m.status === 'FINISHED' && m.startedAt && m.finishedAt)
            played.set(formatOf(m, e), [
              ...(played.get(formatOf(m, e)) ?? []),
              (m.finishedAt.getTime() - m.startedAt.getTime()) / 60_000,
            ])
    const formats = t.events.flatMap((e) => [
      e.matchFormat,
      ...e.stages.flatMap((s) => s.matches.map((m) => formatOf(m, e))),
    ])
    const durations = [...new Set(formats)].map((format) => {
      const defaultMin = getMatchFormat(format as MatchFormatCode).durationMin
      const samples = played.get(format) ?? []
      const realMin = samples.length
        ? Math.round(samples.reduce((a, b) => a + b, 0) / samples.length)
        : null
      const applied =
        realMin !== null && samples.length >= 3 && Math.abs(realMin - defaultMin) / defaultMin > 0.1
      return { format, defaultMin, realMin, samples: samples.length, applied }
    })
    const durationOf = (format: string) => {
      const d = durations.find((x) => x.format === format)
      return d?.applied && d.realMin
        ? d.realMin
        : getMatchFormat(format as MatchFormatCode).durationMin
    }

    const matches: ScheduleMatch[] = []
    for (const event of t.events) {
      const balls = ballRule({
        category: event.category,
        ageGroup: event.ageGroup as AgeGroup,
        version: t.rulesVersion,
      })
      const newBalls = (section: string | null) => t.fftNewBalls && balls.perMatch({ section })
      const eventLabel = `${event.category} ${GENDER[event.gender]}`
      const poolIds: string[] = []
      for (const stage of event.stages) {
        const base = (m: (typeof stage.matches)[number]) => ({
          id: m.id,
          eventId: event.id,
          eventLabel,
          teamAId: m.teamAId,
          teamBId: m.teamBId,
          teamA: m.teamAId ? (name.get(m.teamAId) ?? null) : null,
          teamB: m.teamBId ? (name.get(m.teamBId) ?? null) : null,
          status: m.status,
          courtId: m.courtId,
          scheduledAt: m.scheduledAt?.toISOString() ?? null,
          startedAt: m.startedAt?.toISOString() ?? null,
          finishedAt: m.finishedAt?.toISOString() ?? null,
          version: m.version,
          locked: m.scheduleLocked,
          matchFormat: formatOf(m, event),
          durationMin: durationOf(formatOf(m, event)),
          restMin: minRest(formatOf(m, event)),
          ballBoxes: m.ballBoxes,
          score: (m.score as { a: number; b: number }[] | null) ?? null,
        })
        if (stage.type === 'POOL') {
          for (const m of stage.matches) {
            poolIds.push(m.id)
            const pool = String.fromCharCode(65 + Math.floor(m.order / ORDER_STEP))
            matches.push({
              ...base(m),
              label: `Poule ${pool} · T${m.round}`,
              after: [],
              final: false,
              section: null,
              newBalls: newBalls(null),
            })
          }
          continue
        }
        if (stage.type !== 'BRACKET' || !stage.layout) continue
        const layout = stage.layout as unknown as BracketLayout
        const template = drawTemplate(layout.format, layout.size)
        const byKey = new Map(stage.matches.map((m) => [`${m.round}:${m.order}`, m]))
        const skipped = (m: (typeof stage.matches)[number]) =>
          m.status === 'NOT_PLAYED' && (!m.teamAId || !m.teamBId)
        const keys = templateKeys(template)
        const dbId = (tid: string) => {
          const k = keys.get(tid)
          return k ? byKey.get(`${k.round}:${k.order}`)?.id : undefined
        }
        const from = (s: Source) =>
          'winnerOf' in s ? dbId(s.winnerOf) : 'loserOf' in s ? dbId(s.loserOf) : undefined
        for (const { round, order, match: tm } of keys.values()) {
          const m = byKey.get(`${round}:${order}`)
          // Exempts : rien à programmer
          if (!m || skipped(m)) continue
          const deps = [from(tm.a), from(tm.b)].filter(
            (x): x is string => !!x && !stage.matches.some((y) => y.id === x && skipped(y)),
          )
          matches.push({
            ...base(m),
            label: roundLabel(template, tm),
            // Premier tour après poules : attend la fin de toutes les poules
            after: deps.length ? deps : poolIds,
            final: tm.winnerPlace === 1,
            section: tm.section,
            newBalls: newBalls(tm.section),
          })
        }
      }
    }
    return {
      durations,
      startsOn: day(t.startsOn),
      endsOn: day(t.endsOn),
      dayStartsAt: t.dayStartsAt,
      dayEndsAt: t.dayEndsAt,
      courts: t.courts.map((c) => ({ id: c.id, name: c.name, central: c.isCentral })),
      matches,
      courtClosures: t.courtClosures as CourtClosure[],
      // Disponibilités structurées par paire (PJA-118), jamais dans la vue publique
      ...(!pub && {
        availability: Object.fromEntries(
          (
            await this.prisma.registration.findMany({
              where: {
                event: { tournamentId },
                status: { not: 'WITHDRAWN' },
                availabilitySlots: { not: Prisma.DbNull },
              },
              select: { teamId: true, availabilitySlots: true },
            })
          ).map((r) => [r.teamId, r.availabilitySlots as AvailabilitySlots]),
        ),
      }),
    }
  }

  /** Indisponibilités des pistes préparées avant le tournoi (PJA-119), journalisées. */
  async setClosures(tournamentId: string, userId: string, closures: CourtClosure[]) {
    await this.prisma.tournament.update({
      where: { id: tournamentId },
      data: {
        courtClosures: closures,
        logs: {
          create: { userId, action: 'courts.closures', details: { count: closures.length } },
        },
      },
    })
    return this.view(tournamentId)
  }

  /** Enregistre le planning validé par le JAP (créneaux, pistes, verrous), journalisé. */
  async save(
    tournamentId: string,
    userId: string,
    slots: {
      matchId: string
      courtId: string | null
      scheduledAt: string | null
      locked: boolean
    }[],
    reason?: string,
  ) {
    const own = await this.prisma.match.findMany({
      where: { id: { in: slots.map((s) => s.matchId) }, stage: { event: { tournamentId } } },
      select: { id: true, scheduledAt: true, status: true, teamAId: true, teamBId: true },
    })
    const ok = new Set(own.map((m) => m.id))
    const mine = slots.filter((s) => ok.has(s.matchId))
    await this.prisma.$transaction([
      ...mine.map((s) =>
        this.prisma.match.update({
          where: { id: s.matchId },
          data: {
            courtId: s.courtId,
            scheduledAt: s.scheduledAt ? new Date(s.scheduledAt) : null,
            scheduleLocked: s.locked,
          },
        }),
      ),
      this.prisma.tournamentLog.create({
        data: {
          tournamentId,
          userId,
          action: reason ? 'schedule.replanned' : 'schedule.saved',
          details: { matches: mine.length, ...(reason && { reason }) },
        },
      }),
    ])
    this.live.publish(tournamentId, 'schedule.changed')
    // Horaire déjà annoncé puis déplacé : les paires abonnées sont prévenues (PJA-61)
    const moved = own.filter((m) => {
      const s = mine.find((x) => x.matchId === m.id)
      return (
        m.scheduledAt &&
        s?.scheduledAt &&
        ['PENDING', 'READY', 'CALLED'].includes(m.status) &&
        new Date(s.scheduledAt).getTime() !== m.scheduledAt.getTime()
      )
    })
    const view = await this.view(tournamentId)
    if (moved.length)
      this.notifications.background(() =>
        this.announceMoved(
          tournamentId,
          moved.map((m) => m.id),
        ),
      )
    return view
  }

  /**
   * Paires déjà convoquées dont l'horaire vient de changer : « À reconfirmer », avec les réponses dans la
   * notification si c'est le match de leur convocation. Push seul : un planning retouché dix fois ne
   * remplit pas les boîtes mail, le rappel de la veille s'en charge.
   */
  private async announceMoved(tournamentId: string, matchIds: string[]) {
    const [view, convocations] = await Promise.all([
      this.view(tournamentId, true),
      this.prisma.convocation.findMany({ where: { tournamentId }, orderBy: { createdAt: 'asc' } }),
    ])
    const last = new Map(convocations.map((c) => [c.teamId, c]))
    const courts = new Map(view.courts.map((c) => [c.id, c.name]))
    for (const m of view.matches.filter((x) => matchIds.includes(x.id)))
      for (const teamId of [m.teamAId, m.teamBId]) {
        const c = teamId ? last.get(teamId) : undefined
        const at = m.scheduledAt
        if (!teamId || !c || !at) continue
        await this.notifications.notify({
          tournamentId,
          teamId,
          type: 'CONVOCATION',
          kind: 'MOVED',
          channels: ['push'],
          text: (locale) => ({
            title: translate(locale, 'push.moved.title'),
            body: translate(locale, 'notif.moved.body', {
              when: whenWhere(locale, at, m.courtId ? courts.get(m.courtId) : null),
              match: translateLabel(locale, m.label),
            }),
            url: `${this.env.APP_URL}/c/${c.id}`,
            tag: `match:${m.id}`,
            ...(c.matchId === m.id && { respond: respondFrom(this.env, c.id, at, locale) }),
          }),
        })
      }
  }
}
