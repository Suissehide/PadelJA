import { createHmac, timingSafeEqual } from 'node:crypto'
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'
import { getMatchFormat, isMatchFormat } from '@padelja/fft-rules'
import type { MatchScore, MyTournaments } from '@padelja/shared'
import { loadEnv } from '../config/env'
import { PrismaService } from '../prisma/prisma.service'
import { eventLabel } from '../public/registration.mails'

const DONE = ['FINISHED', 'WALKOVER']
const ACTIVE = ['CONFIRMED', 'WILDCARD', 'QUALIFYING', 'WAITLIST', 'PENDING_VALIDATION']
type Member = { player: { firstName: string; lastName: string } }
const names = (ms: Member[]) =>
  ms.map((m) => `${m.player.firstName} ${m.player.lastName}`).join(' / ')
const ics = (s: string) => s.replace(/[;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n')
const stamp = (d: Date) =>
  d
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '')

/**
 * Espace joueur (PJA-65). Les inscriptions sont rattachées au compte par l'e-mail du joueur,
 * vérifié par le lien magique : celles faites avant la création du compte remontent aussi.
 */
@Injectable()
export class PlayerService {
  private readonly env = loadEnv()
  private readonly secret = this.env.BETTER_AUTH_SECRET ?? 'padelja-dev-ics'

  constructor(private readonly prisma: PrismaService) {}

  private sign(userId: string) {
    return createHmac('sha256', `${this.secret}:ics`)
      .update(userId)
      .digest('base64url')
      .slice(0, 22)
  }

  calendarUrl(userId: string) {
    return `${this.env.BETTER_AUTH_URL}/public/calendar/${userId}.${this.sign(userId)}.ics`
  }

  private async data(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } })
    if (!user) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Compte supprimé' })
    const email = { equals: user.email, mode: 'insensitive' as const }
    // E-mail du joueur (import MOJA, saisie du JAP) ou contact laissé à l'inscription en ligne
    return this.prisma.team.findMany({
      where: {
        OR: [
          { members: { some: { player: { email } } } },
          { registrations: { some: { contactEmail: email } } },
        ],
      },
      include: {
        members: { include: { player: true }, orderBy: { position: 'asc' } },
        registrations: {
          include: { event: { include: { tournament: { include: { club: true } } } } },
        },
        convocations: { orderBy: { createdAt: 'desc' } },
        matchesAsA: {
          include: {
            stage: { select: { eventId: true } },
            court: true,
            teamB: { include: { members: { include: { player: true } } } },
          },
        },
        matchesAsB: {
          include: {
            stage: { select: { eventId: true } },
            court: true,
            teamA: { include: { members: { include: { player: true } } } },
          },
        },
      },
    })
  }

  async tournaments(userId: string): Promise<MyTournaments> {
    const rows = await this.data(userId)
    const today = new Date(new Date().toDateString())
    const list: MyTournaments['tournaments'] = []
    let played = 0
    let won = 0
    for (const team of rows) {
      for (const r of team.registrations) {
        const t = r.event.tournament
        const matches = [
          ...team.matchesAsA.map((m) => ({ m, side: 'a' as const, other: m.teamB })),
          ...team.matchesAsB.map((m) => ({ m, side: 'b' as const, other: m.teamA })),
        ]
          .filter(({ m }) => m.stage.eventId === r.eventId && m.teamAId && m.teamBId)
          .sort((x, y) => (x.m.scheduledAt?.getTime() ?? 0) - (y.m.scheduledAt?.getTime() ?? 0))
        const mine = []
        for (const { m, side, other } of matches) {
          const done = DONE.includes(m.status)
          if (done && m.status === 'FINISHED') {
            played++
            if (m.winnerId === team.id) won++
          }
          const score = ((m.score as MatchScore | null) ?? [])
            .map((s) => (side === 'a' ? `${s.a}-${s.b}` : `${s.b}-${s.a}`))
            .join(' ')
          mine.push({
            scheduledAt: m.scheduledAt?.toISOString() ?? null,
            court: m.court?.name ?? null,
            opponent: other ? names(other.members) : '',
            score: m.status === 'WALKOVER' ? 'W.O.' : score,
            won: done && m.winnerId ? m.winnerId === team.id : null,
          })
        }
        list.push({
          code: t.code,
          name: t.name,
          club: t.club.name,
          startsOn: t.startsOn.toISOString().slice(0, 10),
          endsOn: t.endsOn.toISOString().slice(0, 10),
          event: eventLabel(r.event),
          pair: names(team.members),
          status: r.status,
          upcoming: t.endsOn >= today,
          convocationId: team.convocations.find((c) => c.tournamentId === t.id)?.id ?? null,
          matches: mine,
        })
      }
    }
    list.sort((a, b) => b.startsOn.localeCompare(a.startsOn))
    return {
      calendarUrl: this.calendarUrl(userId),
      stats: {
        tournaments: new Set(list.map((x) => x.code)).size,
        played,
        won,
        categories: [...new Set(list.map((x) => x.event))],
      },
      tournaments: list,
    }
  }

  /** Abonnement calendrier : chaque match programmé, sinon le tournoi en journée entière. */
  async calendar(token: string) {
    const [userId, sig] = token.replace(/\.ics$/, '').split('.')
    const expected = userId ? this.sign(userId) : ''
    if (
      !userId ||
      !sig ||
      sig.length !== expected.length ||
      !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))
    )
      throw new ForbiddenException({ code: 'BAD_TOKEN', message: 'Lien de calendrier invalide' })
    const rows = await this.data(userId)
    const events: string[] = []
    const now = stamp(new Date())
    for (const team of rows) {
      for (const r of team.registrations) {
        if (!ACTIVE.includes(r.status)) continue
        const t = r.event.tournament
        const label = `${t.name} · ${eventLabel(r.event)}`
        const duration = isMatchFormat(r.event.matchFormat)
          ? getMatchFormat(r.event.matchFormat).durationMin
          : 60
        const scheduled = [...team.matchesAsA, ...team.matchesAsB].filter(
          (m) => m.scheduledAt && !DONE.includes(m.status) && m.stage.eventId === r.eventId,
        )
        if (scheduled.length)
          for (const m of scheduled) {
            const start = m.scheduledAt as Date
            events.push(
              [
                'BEGIN:VEVENT',
                `UID:match-${m.id}@padelja`,
                `DTSTAMP:${now}`,
                `DTSTART:${stamp(start)}`,
                `DTEND:${stamp(new Date(start.getTime() + duration * 60_000))}`,
                `SUMMARY:${ics(`Padel · ${label}`)}`,
                `LOCATION:${ics([t.club.name, m.court?.name].filter(Boolean).join(' · '))}`,
                'END:VEVENT',
              ].join('\r\n'),
            )
          }
        else {
          const end = new Date(t.endsOn.getTime() + 86_400_000)
          events.push(
            [
              'BEGIN:VEVENT',
              `UID:reg-${r.id}@padelja`,
              `DTSTAMP:${now}`,
              `DTSTART;VALUE=DATE:${t.startsOn.toISOString().slice(0, 10).replace(/-/g, '')}`,
              `DTEND;VALUE=DATE:${end.toISOString().slice(0, 10).replace(/-/g, '')}`,
              `SUMMARY:${ics(`Padel · ${label}`)}`,
              `LOCATION:${ics(t.club.name)}`,
              'END:VEVENT',
            ].join('\r\n'),
          )
        }
      }
    }
    return [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Padel JA//FR',
      'CALSCALE:GREGORIAN',
      'X-WR-CALNAME:Padel JA',
      ...events,
      'END:VCALENDAR',
      '',
    ].join('\r\n')
  }
}
