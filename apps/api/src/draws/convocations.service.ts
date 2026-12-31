import { ConflictException, Injectable, NotFoundException, type OnModuleInit } from '@nestjs/common'
import {
  type ConvocationTeam,
  convocationSms,
  convocationText,
  DEFAULT_LOCALE,
  pickLocale,
  printName,
  translate,
  translateLabel,
} from '@padelja/shared'
import { loadEnv } from '../config/env'
import { JobsService } from '../jobs/jobs.service'
import { LiveGateway } from '../live/live.gateway'
import { NotificationsService } from '../notifications/notifications.service'
import { respondFrom, shortWhen, whenWhere } from '../notifications/notifications.texts'
import { emailsOf, teamPeople } from '../notifications/recipients'
import { PrismaService } from '../prisma/prisma.service'
import { shareBalances } from '../registrations/shares'
import { SmsService } from '../sms/sms.service'
import { convocationMail } from './convocations.mails'
import { ScheduleService } from './schedule.service'

const TO_PLAY = new Set(['PENDING', 'READY', 'CALLED'])
const DAY = 24 * 3600 * 1000
const RECENT = 3 * 3600 * 1000
const SEND_JOB = 'convocations.send'
const REMINDER_JOB = 'convocations.reminder'
type Channel = 'EMAIL' | 'SMS' | 'WHATSAPP'
type Deferred = { tournamentId: string; userId: string; teamIds: string[]; channel?: Channel }

/** Prochain match d'une paire, en cours compris. */
const nextMatch = <M extends { status: string; scheduledAt: string | null }>(mine: M[]) =>
  mine
    .filter((m) => m.status === 'IN_PROGRESS' || TO_PLAY.has(m.status))
    .sort((a, b) => (a.scheduledAt ?? 'z').localeCompare(b.scheduledAt ?? 'z'))[0]

/** Convocations des paires à leur prochain match : e-mail ou lien WhatsApp, accusé de lecture par lien unique. */
@Injectable()
export class ConvocationsService implements OnModuleInit {
  private readonly env = loadEnv()
  constructor(
    private readonly prisma: PrismaService,
    private readonly schedule: ScheduleService,
    private readonly sms: SmsService,
    private readonly notifications: NotificationsService,
    private readonly live: LiveGateway,
    private readonly jobs: JobsService,
  ) {}

  /** Tâches de fond (PJA-48) : convocations différées et rappel de la veille à 18 h. */
  async onModuleInit() {
    await this.jobs.handle<Deferred>(SEND_JOB, async (d) => {
      await this.send(d.tournamentId, d.userId, d.teamIds, d.channel ?? 'EMAIL')
    })
    await this.jobs.handle(REMINDER_JOB, () => this.remindTomorrow(), { cron: '0 18 * * *' })
  }

  /** Programme l'envoi par e-mail ; la même demande deux fois ne crée qu'une tâche. */
  async sendLater(
    tournamentId: string,
    userId: string,
    teamIds: string[],
    sendAt: string,
    channel: Channel = 'EMAIL',
  ) {
    const ids = [...teamIds].sort()
    await this.jobs.send(
      SEND_JOB,
      { tournamentId, userId, teamIds: ids, channel } satisfies Deferred,
      {
        startAfter: new Date(sendAt),
        key: `convocation:${tournamentId}:${channel}:${ids.join(',')}:${sendAt}`,
      },
    )
    return { scheduledFor: sendAt, sent: [] }
  }

  /**
   * La veille à 18 h. Veille du tournoi : les paires pas encore convoquées (ou dont l'horaire a changé)
   * reçoivent leur convocation, au nom du JAP principal. Chaque veille de match, celles qui n'ont pas
   * répondu reçoivent un rappel. Rejouer la tâche n'envoie rien de plus.
   */
  async remindTomorrow(now = new Date()) {
    const paris = (d: Date | string) =>
      new Date(d).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })
    const day = paris(new Date(now.getTime() + DAY))
    const tomorrow = new Date(`${day}T00:00:00Z`)
    const tournaments = await this.prisma.tournament.findMany({
      where: {
        startsOn: { lte: tomorrow },
        endsOn: { gte: tomorrow },
        status: { notIn: ['DRAFT', 'ARCHIVED', 'CANCELLED'] },
        deletedAt: null,
      },
      select: {
        id: true,
        startsOn: true,
        referees: { where: { role: 'JAP' }, select: { userId: true } },
      },
    })
    for (const t of tournaments) {
      const { teams } = await this.list(t.id)
      const jap = t.referees[0]?.userId
      const convoke =
        jap && t.startsOn.getTime() === tomorrow.getTime()
          ? teams.filter((x) => (x.status === 'TODO' || x.status === 'STALE') && x.emails.length)
          : []
      if (jap && convoke.length)
        await this.send(
          t.id,
          jap,
          convoke.map((x) => x.teamId),
          'EMAIL',
        )
      const unanswered = teams.filter(
        (x) =>
          x.match &&
          paris(x.match.scheduledAt) === day &&
          ['SENT', 'READ', 'STALE'].includes(x.status) &&
          !convoke.includes(x) &&
          // Convoquée dans l'après-midi : pas de rappel dans la foulée
          (!x.sentAt || Date.parse(x.sentAt) < now.getTime() - RECENT),
      )
      for (const x of unanswered) await this.remind(t.id, x)
    }
  }

  /** Rappel de la veille à une paire qui n'a pas répondu à sa convocation. */
  private async remind(tournamentId: string, tm: ConvocationTeam) {
    const m = tm.match
    const c = await this.prisma.convocation.findFirst({
      where: { tournamentId, teamId: tm.teamId },
      orderBy: { createdAt: 'desc' },
    })
    if (!m || !c) return
    await this.notifications.notify({
      tournamentId,
      teamId: tm.teamId,
      type: 'CONVOCATION',
      kind: 'CONVOCATION_REMINDER',
      key: `convocation-reminder:${c.id}:${m.scheduledAt}`,
      text: (l) => ({
        title: translate(l, 'notif.convReminder.title', { when: shortWhen(l, m.scheduledAt) }),
        body: translate(
          l,
          tm.status === 'STALE' ? 'notif.convReminder.moved' : 'notif.convReminder.body',
          { event: translateLabel(l, tm.eventLabel), match: translateLabel(l, m.label) },
        ),
        url: `${this.env.APP_URL}/c/${c.id}`,
        button: translate(l, 'mail.convocation.confirm'),
        tag: `match:${m.id}`,
        respond: respondFrom(this.env, c.id, m.scheduledAt, l),
      }),
    })
  }

  async list(tournamentId: string) {
    const [v, t] = await Promise.all([
      // Adversaire et texte envoyés aux joueurs : noms de la vue publique
      this.schedule.view(tournamentId, true),
      this.prisma.tournament.findUniqueOrThrow({
        where: { id: tournamentId },
        include: { club: { select: { smsCredits: true } } },
      }),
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
        select: {
          teamId: true,
          checkedInAt: true,
          payments: true,
          contactEmail: true,
          contactPhone: true,
          locale: true,
          shares: {
            select: { id: true, priceCents: true, playerId: true, email: true, payToken: true },
          },
        },
      }),
    ])
    const checkedIn = new Map(regs.map((r) => [r.teamId, r.checkedInAt]))
    const due = new Map(
      regs.map((r) => [
        r.teamId,
        shareBalances(r.shares, r.payments).reduce((sum, x) => sum + x.remainingCents, 0),
      ]),
    )
    const last = new Map(convs.map((c) => [c.teamId, c]))
    const upcoming = v.matches
      .filter((m) => m.scheduledAt && TO_PLAY.has(m.status))
      .sort((a, b) => (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? ''))

    const rows: ConvocationTeam[] = teams.map((tm) => {
      const m = upcoming.find((x) => x.teamAId === tm.id || x.teamBId === tm.id)
      const any = v.matches.find((x) => x.teamAId === tm.id || x.teamBId === tm.id)
      const c = last.get(tm.id)
      const mine = m?.teamAId === tm.id
      const people = teamPeople(
        tm.members,
        regs.find((r) => r.teamId === tm.id),
      )
      const status = !m
        ? 'NONE'
        : !c || c.matchId !== m.id
          ? 'TODO'
          : c.convokedAt.toISOString() !== m.scheduledAt
            ? 'STALE'
            : c.response === 'CONFIRMED' || c.response === 'DECLINED'
              ? c.response
              : c.readAt
                ? 'READ'
                : 'SENT'
      return {
        teamId: tm.id,
        // Écran du JAP (pointage) : nom complet
        team: tm.members.map((x) => printName(x.player, false)).join(' / '),
        eventId: any?.eventId ?? '',
        eventLabel: any?.eventLabel ?? '',
        checkedInAt: checkedIn.get(tm.id)?.toISOString() ?? null,
        dueCents: due.get(tm.id) ?? 0,
        emails: emailsOf(people),
        phone: people.find((p) => p.phone)?.phone ?? null,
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
        channel: c?.channel ?? null,
        comment: c?.comment ?? null,
        respondedAt: c?.respondedAt?.toISOString() ?? null,
      }
    })
    return {
      tournament: t.name,
      teams: rows,
      sms: {
        ...(await this.sms.stats(tournamentId)),
        credits: t.club.smsCredits,
        matchCalls: t.smsMatchCalls,
      },
    }
  }

  /**
   * Crée une convocation par paire (lien unique) et prévient les deux joueurs : notification toujours,
   * e-mail ou SMS selon le moyen choisi par le JAP. Un joueur qui a coupé ce type ne reçoit rien.
   */
  async send(tournamentId: string, userId: string, teamIds: string[], channel: Channel) {
    const { tournament, teams } = await this.list(tournamentId)
    const regs = await this.prisma.registration.findMany({
      where: { teamId: { in: teamIds }, event: { tournamentId } },
      select: { teamId: true, locale: true },
    })
    const locales = new Map(regs.map((r) => [r.teamId, pickLocale(r.locale)]))
    let smsIssue: string | null = null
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
      const locale = locales.get(tm.teamId) ?? DEFAULT_LOCALE
      const text = convocationText({ tournament, eventLabel: tm.eventLabel, ...m, url }, locale)
      const r = await this.notifications.notify({
        tournamentId,
        teamId: tm.teamId,
        type: 'CONVOCATION',
        kind: 'CONVOCATION',
        channels: channel === 'EMAIL' ? ['push', 'email'] : ['push'],
        text: (l) => ({
          title: translate(l, 'notif.convocation.title', {
            when: whenWhere(l, m.scheduledAt, m.court),
          }),
          body: translate(l, m.opponent ? 'notif.convocation.against' : 'notif.convocation.body', {
            tournament,
            event: translateLabel(l, tm.eventLabel),
            match: translateLabel(l, m.label),
            opponent: m.opponent,
          }),
          url,
          tag: `match:${m.id}`,
          respond: respondFrom(this.env, c.id, m.scheduledAt, l),
        }),
        mail: (to, l) =>
          convocationMail(to, { tournament, eventLabel: tm.eventLabel, ...m, url, text }, l),
        ...(channel === 'SMS' &&
          !smsIssue && {
            teamSms: (l) => convocationSms({ tournament, ...m, url }, l),
          }),
      })
      if (r.smsIssue === 'NO_CREDITS') smsIssue = r.smsIssue
      const { email: emails, sms } = r
      sent.push({ teamId: tm.teamId, url, text, phone: tm.phone, emails, sms })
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
    return { sent, smsIssue }
  }

  /**
   * Statut et moyen posés par le JAP (PJA-120) : met à jour la convocation du prochain match, ou la crée
   * (convocation de vive voix ou par téléphone).
   */
  async update(
    tournamentId: string,
    userId: string,
    teamId: string,
    input: {
      status: 'PENDING' | 'CONFIRMED' | 'DECLINED'
      channel: Channel | 'ONSITE' | 'PHONE'
      comment: string
    },
  ) {
    const { teams } = await this.list(tournamentId)
    const tm = teams.find((t) => t.teamId === teamId)
    if (!tm?.match)
      throw new NotFoundException({
        code: 'NO_MATCH',
        message: 'Pas de match programmé pour cette paire',
      })
    const m = tm.match
    const data = {
      channel: input.channel,
      comment: input.comment || null,
      response: input.status === 'PENDING' ? null : input.status,
      respondedAt: input.status === 'PENDING' ? null : new Date(),
    }
    const current = await this.prisma.convocation.findFirst({
      where: { tournamentId, teamId, matchId: m.id, convokedAt: new Date(m.scheduledAt) },
      orderBy: { createdAt: 'desc' },
    })
    if (current) await this.prisma.convocation.update({ where: { id: current.id }, data })
    else
      await this.prisma.convocation.create({
        data: {
          tournamentId,
          teamId,
          matchId: m.id,
          convokedAt: new Date(m.scheduledAt),
          sentAt: new Date(),
          ...data,
        },
      })
    await this.prisma.tournamentLog.create({
      data: { tournamentId, userId, action: 'convocation.updated', details: { teamId, ...input } },
    })
    this.live.publish(tournamentId, 'convocation', undefined, true)
    return this.list(tournamentId)
  }

  /**
   * Réponse du joueur depuis son lien ou la notification, visible du JAP en direct. `at` : horaire qu'il
   * a sous les yeux ; s'il a changé depuis, la réponse est refusée, sinon elle vaut pour cet horaire.
   */
  async respond(id: string, response: 'CONFIRMED' | 'DECLINED', at?: string | null) {
    const c = await this.prisma.convocation.findUnique({ where: { id } })
    if (!c) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Convocation introuvable' })
    let next: { matchId: string; convokedAt: Date } | null = null
    if (at) {
      const view = await this.schedule.view(c.tournamentId, true)
      const m = nextMatch(
        view.matches.filter((x) => x.teamAId === c.teamId || x.teamBId === c.teamId),
      )
      if (!m?.scheduledAt || Date.parse(m.scheduledAt) !== Date.parse(at))
        throw new ConflictException({
          code: 'SCHEDULE_CHANGED',
          message: 'L’horaire a changé entre-temps : ouvre ta convocation',
        })
      next = { matchId: m.id, convokedAt: new Date(m.scheduledAt) }
    }
    await this.prisma.convocation.update({
      where: { id },
      data: { response, respondedAt: new Date(), readAt: c.readAt ?? new Date(), ...next },
    })
    this.live.publish(c.tournamentId, 'convocation', undefined, true)
    return this.read(id)
  }

  /** Réglage de l'appel des matchs, avec le solde SMS du club. */
  async matchCalls(tournamentId: string) {
    const t = await this.prisma.tournament.findUniqueOrThrow({
      where: { id: tournamentId },
      select: { pushMatchCalls: true, smsMatchCalls: true, club: { select: { smsCredits: true } } },
    })
    return { push: t.pushMatchCalls, sms: t.smsMatchCalls, credits: t.club.smsCredits }
  }

  async setMatchCalls(tournamentId: string, input: { push: boolean; sms: boolean }) {
    await this.prisma.tournament.update({
      where: { id: tournamentId },
      data: { pushMatchCalls: input.push, smsMatchCalls: input.sms },
    })
    return this.matchCalls(tournamentId)
  }

  async setSms(tournamentId: string, matchCalls: boolean) {
    await this.prisma.tournament.update({
      where: { id: tournamentId },
      data: { smsMatchCalls: matchCalls },
    })
    return this.list(tournamentId)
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
  /** Page « ma paire » : l'ouverture vaut accusé de lecture ; le lien expire 7 jours après la fin du tournoi. */
  async read(id: string) {
    const c = await this.prisma.convocation.findUnique({
      where: { id },
      include: { tournament: { select: { name: true, code: true, endsOn: true } } },
    })
    if (!c) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Convocation introuvable' })
    if (c.tournament.endsOn.getTime() + 8 * DAY < Date.now())
      throw new NotFoundException({
        code: 'EXPIRED',
        message: 'Lien expiré : le tournoi est terminé',
      })
    if (!c.readAt) {
      await this.prisma.convocation.update({ where: { id }, data: { readAt: new Date() } })
      this.live.publish(c.tournamentId, 'convocation', undefined, true)
    }
    const v = await this.schedule.view(c.tournamentId, true)
    const court = new Map(v.courts.map((x) => [x.id, x.name]))
    const mine = v.matches.filter((m) => m.teamAId === c.teamId || m.teamBId === c.teamId)
    const side = (m: (typeof mine)[number]) =>
      m.teamAId === c.teamId
        ? { team: m.teamA, opponent: m.teamB }
        : { team: m.teamB, opponent: m.teamA }
    const next = nextMatch(mine)
    const done = mine.filter((m) => m.status === 'FINISHED' || m.status === 'WALKOVER')
    const scores = new Map(
      (
        await this.prisma.match.findMany({
          where: { id: { in: done.map((m) => m.id) } },
          select: { id: true, score: true, winnerId: true, teamAId: true },
        })
      ).map((m) => [m.id, m]),
    )
    return {
      tournament: c.tournament.name,
      tournamentId: c.tournamentId,
      code: c.tournament.code,
      eventLabel: mine[0]?.eventLabel ?? '',
      team: (mine[0] && side(mine[0]).team) ?? '',
      response: c.response === 'CONFIRMED' || c.response === 'DECLINED' ? c.response : null,
      next: next
        ? {
            label: next.label,
            scheduledAt: next.scheduledAt,
            court: next.courtId ? (court.get(next.courtId) ?? null) : null,
            opponent: side(next).opponent,
            status: next.status,
            changed: next.id !== c.matchId || next.scheduledAt !== c.convokedAt.toISOString(),
          }
        : null,
      played: done.map((m) => {
        const r = scores.get(m.id)
        const sets = (r?.score ?? []) as { a: number; b: number }[]
        const asA = r?.teamAId === c.teamId
        return {
          label: m.label,
          opponent: side(m).opponent,
          score:
            m.status === 'WALKOVER'
              ? 'W.O.'
              : sets.map((x) => (asA ? `${x.a}-${x.b}` : `${x.b}-${x.a}`)).join(' '),
          won: r?.winnerId === c.teamId,
        }
      }),
    }
  }
}
