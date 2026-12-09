import { Injectable, NotFoundException } from '@nestjs/common'
import { type ConvocationTeam, convocationText } from '@padelja/shared'
import { loadEnv } from '../config/env'
import { LiveGateway } from '../live/live.gateway'
import { MailService } from '../mail/mail.service'
import { PrismaService } from '../prisma/prisma.service'
import { ScheduleService } from './schedule.service'

const TO_PLAY = new Set(['PENDING', 'READY', 'CALLED'])

/** Convocations des paires à leur prochain match : e-mail ou lien WhatsApp, accusé de lecture par lien unique. */
@Injectable()
export class ConvocationsService {
  private readonly env = loadEnv()
  constructor(
    private readonly prisma: PrismaService,
    private readonly schedule: ScheduleService,
    private readonly mail: MailService,
    private readonly live: LiveGateway,
  ) {}

  async list(tournamentId: string) {
    const [v, t] = await Promise.all([
      this.schedule.view(tournamentId),
      this.prisma.tournament.findUniqueOrThrow({ where: { id: tournamentId } }),
    ])
    const court = new Map(v.courts.map((c) => [c.id, c.name]))
    const teamIds = [...new Set(v.matches.flatMap((m) => [m.teamAId, m.teamBId]))].filter(
      (x): x is string => !!x,
    )
    const [teams, convs, regs] = await Promise.all([
      this.prisma.team.findMany({
        where: { id: { in: teamIds } },
        include: { members: { include: { player: true }, orderBy: { position: 'asc' } } },
      }),
      this.prisma.convocation.findMany({ where: { tournamentId }, orderBy: { createdAt: 'asc' } }),
      this.prisma.registration.findMany({
        where: { teamId: { in: teamIds }, event: { tournamentId } },
        select: { teamId: true, checkedInAt: true },
      }),
    ])
    const checkedIn = new Map(regs.map((r) => [r.teamId, r.checkedInAt]))
    const last = new Map(convs.map((c) => [c.teamId, c]))
    const upcoming = v.matches
      .filter((m) => m.scheduledAt && TO_PLAY.has(m.status))
      .sort((a, b) => (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? ''))

    const rows: ConvocationTeam[] = teams.map((tm) => {
      const m = upcoming.find((x) => x.teamAId === tm.id || x.teamBId === tm.id)
      const any = v.matches.find((x) => x.teamAId === tm.id || x.teamBId === tm.id)
      const c = last.get(tm.id)
      const mine = m?.teamAId === tm.id
      const status = !m
        ? 'NONE'
        : !c || c.matchId !== m.id
          ? 'TODO'
          : c.convokedAt.toISOString() !== m.scheduledAt
            ? 'STALE'
            : c.readAt
              ? 'READ'
              : 'SENT'
      return {
        teamId: tm.id,
        team: tm.members.map((x) => x.player.lastName).join(' / '),
        eventId: any?.eventId ?? '',
        eventLabel: any?.eventLabel ?? '',
        checkedInAt: checkedIn.get(tm.id)?.toISOString() ?? null,
        emails: tm.members.flatMap((x) => (x.player.email ? [x.player.email] : [])),
        phone: tm.members.find((x) => x.player.phone)?.player.phone ?? null,
        match: m?.scheduledAt
          ? {
              id: m.id,
              label: m.label,
              scheduledAt: m.scheduledAt,
              court: m.courtId ? (court.get(m.courtId) ?? null) : null,
              opponent: mine ? m.teamB : m.teamA,
            }
          : null,
        status,
        sentAt: c?.sentAt?.toISOString() ?? null,
        readAt: c?.readAt?.toISOString() ?? null,
      }
    })
    return { tournament: t.name, teams: rows }
  }

  /** Crée une convocation par paire (lien unique) ; par e-mail, l'envoie aux joueurs qui ont une adresse. */
  async send(
    tournamentId: string,
    userId: string,
    teamIds: string[],
    channel: 'EMAIL' | 'WHATSAPP',
  ) {
    const { tournament, teams } = await this.list(tournamentId)
    const wanted = new Set(teamIds)
    const sent = []
    for (const tm of teams) {
      const m = tm.match
      if (!wanted.has(tm.teamId) || !m) continue
      const c = await this.prisma.convocation.create({
        data: {
          tournamentId,
          teamId: tm.teamId,
          matchId: m.id,
          convokedAt: new Date(m.scheduledAt),
          channel,
          sentAt: new Date(),
        },
      })
      const url = `${this.env.APP_URL}/c/${c.id}`
      const text = convocationText({ tournament, eventLabel: tm.eventLabel, ...m, url })
      let emails = 0
      if (channel === 'EMAIL')
        for (const to of tm.emails) {
          await this.mail.send({
            to,
            subject: `Convocation ${tournament} : ${m.label}`,
            text,
            html: `<p>${text.replaceAll('\n', '<br>').replace(url, `<a href="${url}">${url}</a>`)}</p>`,
          })
          emails++
        }
      sent.push({ teamId: tm.teamId, url, text, phone: tm.phone, emails })
    }
    await this.prisma.tournamentLog.create({
      data: {
        tournamentId,
        userId,
        action: 'convocations.sent',
        details: { channel, teams: sent.length },
      },
    })
    this.live.publish(tournamentId, 'convocation', undefined, true)
    return { sent }
  }

  /** Pointage d'une paire à l'accueil (ou annulation). */
  async checkIn(tournamentId: string, userId: string, teamId: string, present: boolean) {
    const { count } = await this.prisma.registration.updateMany({
      where: { teamId, event: { tournamentId } },
      data: { checkedInAt: present ? new Date() : null },
    })
    if (!count) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Paire introuvable' })
    await this.prisma.tournamentLog.create({
      data: {
        tournamentId,
        userId,
        action: present ? 'team.checked_in' : 'team.check_in_cancelled',
        details: { teamId },
      },
    })
    this.live.publish(tournamentId, 'checkin', undefined, true)
    return this.list(tournamentId)
  }

  /** Ouverture du lien par un joueur : accusé de lecture et horaire à jour. */
  async read(id: string) {
    const c = await this.prisma.convocation.findUnique({ where: { id } })
    if (!c) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Convocation introuvable' })
    if (!c.readAt) {
      await this.prisma.convocation.update({ where: { id }, data: { readAt: new Date() } })
      this.live.publish(c.tournamentId, 'convocation', undefined, true)
    }
    // ponytail: recharge tout le planning du tournoi pour une paire ; à cibler si la page est très consultée
    const { tournament, teams } = await this.list(c.tournamentId)
    const tm = teams.find((x) => x.teamId === c.teamId)
    if (!tm?.match)
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Plus de match à venir' })
    return {
      tournament,
      eventLabel: tm.eventLabel,
      team: tm.team,
      ...tm.match,
      changed: tm.match.id !== c.matchId || tm.match.scheduledAt !== c.convokedAt.toISOString(),
    }
  }
}
