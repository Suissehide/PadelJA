import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common'
import {
  type BannerDuration,
  type MessageChannel,
  type MessageContent,
  type MessagesView,
  messageFitsSms,
  messageSms,
  messageText,
  messageTitle,
  pickLocale,
  type SendMessage,
} from '@padelja/shared'
import { loadEnv } from '../config/env'
import type { Prisma } from '../generated/prisma/client'
import { JobsService } from '../jobs/jobs.service'
import { LiveGateway } from '../live/live.gateway'
import { MailService } from '../mail/mail.service'
import { NotificationsService } from '../notifications/notifications.service'
import { PrismaService } from '../prisma/prisma.service'
import { eventLabel } from '../public/registration.mails'
import { PushService } from '../push/push.service'
import { SmsService } from '../sms/sms.service'
import { publicMessage } from './banners'
import { tournamentMessageMail } from './messages.mails'
import { recipientsOf } from './recipients'

const SEND_JOB = 'messages.send'
const HOUR = 3600 * 1000
const DAY = 24 * HOUR
/** Paires qui jouent : ni liste d'attente, ni désistement, ni joueur seul. */
const PLAYING: Prisma.EnumRegistrationStatusFilter = { in: ['CONFIRMED', 'WILDCARD', 'QUALIFYING'] }
const TO_PLAY: Prisma.EnumMatchStatusFilter = { in: ['PENDING', 'READY', 'CALLED'] }

/** Fin du bandeau. Fin de journée = minuit UTC, soit 1 h ou 2 h du matin à Paris. */
export function bannerEnd(duration: BannerDuration, endsOn: Date, now = new Date()) {
  if (duration === 'HOURS') return new Date(now.getTime() + 2 * HOUR)
  const today = now.toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })
  const endOfDay = new Date(`${today}T00:00:00Z`).getTime() + DAY
  return new Date(duration === 'DAY' ? endOfDay : Math.max(endOfDay, endsOn.getTime() + DAY))
}

/** Message du JA à un groupe de paires (PJA-124) : bandeau public tout de suite, le reste en tâche de fond. */
@Injectable()
export class MessagesService implements OnModuleInit {
  private readonly env = loadEnv()
  private readonly logger = new Logger('Messages')

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly sms: SmsService,
    private readonly push: PushService,
    private readonly notifications: NotificationsService,
    private readonly live: LiveGateway,
    private readonly jobs: JobsService,
  ) {}

  async onModuleInit() {
    await this.jobs.handle<{ messageId: string }>(SEND_JOB, (d) => this.deliver(d.messageId))
  }

  /** Destinataires possibles avec leur coût, et messages déjà envoyés. */
  async view(tournamentId: string): Promise<MessagesView> {
    const [t, regs, matches, messages] = await Promise.all([
      this.prisma.tournament.findUniqueOrThrow({
        where: { id: tournamentId },
        include: {
          club: { select: { smsCredits: true } },
          events: { orderBy: { createdAt: 'asc' } },
        },
      }),
      this.registrations({ event: { tournamentId } }),
      this.prisma.match.findMany({
        where: {
          stage: { event: { tournamentId } },
          status: TO_PLAY,
          scheduledAt: { not: null },
        },
        select: { scheduledAt: true, teamAId: true, teamBId: true },
        orderBy: { scheduledAt: 'asc' },
      }),
      this.prisma.tournamentMessage.findMany({
        where: { tournamentId },
        include: { user: { select: { name: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ])
    const devices = await this.notifications.teamDevices(recipientsOf(regs))
    const count = (list: typeof regs) => {
      const to = recipientsOf(list)
      return {
        pairs: to.length,
        emails: to.reduce((n, r) => n + r.emails.length, 0),
        sms: to.filter((r) => r.phone).length,
        devices: devices.filter((d) => to.some((r) => r.teamId === d.teamId)).length,
      }
    }
    const none = { eventId: null, eventLabel: null, slotAt: null }
    const slots = new Map<string, Set<string>>()
    for (const m of matches) {
      const at = m.scheduledAt?.toISOString() ?? ''
      const teams = slots.get(at) ?? new Set()
      for (const id of [m.teamAId, m.teamBId]) if (id) teams.add(id)
      slots.set(at, teams)
    }
    return {
      tournament: t.name,
      published: t.status !== 'DRAFT',
      credits: t.club.smsCredits,
      audiences: [
        { ...none, audience: 'ALL' as const, ...count(regs) },
        ...t.events.map((e) => ({
          ...none,
          audience: 'EVENT' as const,
          eventId: e.id,
          eventLabel: eventLabel(e),
          ...count(regs.filter((r) => r.eventId === e.id)),
        })),
        { ...none, audience: 'ABSENT' as const, ...count(regs.filter((r) => !r.checkedInAt)) },
        ...[...slots].map(([slotAt, teams]) => ({
          ...none,
          audience: 'SLOT' as const,
          slotAt,
          ...count(regs.filter((r) => teams.has(r.teamId))),
        })),
      ].filter((a) => a.audience === 'ALL' || a.pairs > 0),
      messages: messages.map((m) => ({
        ...publicMessage(m),
        author: m.user?.name || m.user?.email || null,
        channels: m.channels as MessageChannel[],
        pairs: m.teamIds.length,
        emails: m.emails,
        sms: m.sms,
        pushes: m.pushes ?? 0,
        failures: m.failures,
        smsIssue: m.smsIssue,
        sentAt: m.sentAt?.toISOString() ?? null,
        bannerOn: !!m.bannerUntil && m.bannerUntil > new Date(),
      })),
    }
  }

  async send(tournamentId: string, userId: string, input: SendMessage) {
    const known = await this.prisma.tournamentMessage.findUnique({
      where: { clientRef: input.clientRef },
    })
    if (known) return this.view(tournamentId)
    const t = await this.prisma.tournament.findUniqueOrThrow({
      where: { id: tournamentId },
      include: { events: true },
    })
    const channels = [...new Set(input.channels)]
    if (channels.includes('BANNER') && t.status === 'DRAFT')
      throw new ConflictException({
        code: 'NOT_PUBLISHED',
        message: 'Le tournoi est en brouillon : pas encore de page publique pour le bandeau',
      })
    if (channels.includes('SMS') && !messageFitsSms(t.name, input))
      throw new BadRequestException({
        code: 'SMS_TOO_LONG',
        message: 'Message trop long pour un SMS (160 caractères)',
      })
    const event =
      input.audience === 'EVENT' ? t.events.find((e) => e.id === input.eventId) : undefined
    if (input.audience === 'EVENT' && !event)
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Épreuve introuvable' })
    const slotAt = input.audience === 'SLOT' && input.slotAt ? new Date(input.slotAt) : null
    const regs = await this.registrations({
      event: { tournamentId },
      ...(event && { eventId: event.id }),
      ...(input.audience === 'ABSENT' && { checkedInAt: null }),
      ...(slotAt && { teamId: { in: await this.slotTeams(tournamentId, slotAt) } }),
    })
    const teamIds = [...new Set(regs.map((r) => r.teamId))]
    const direct = channels.some((c) => c !== 'BANNER')
    if (direct && !teamIds.length)
      throw new ConflictException({
        code: 'NO_RECIPIENTS',
        message: 'Aucune paire à prévenir',
      })
    const content = {
      kind: input.kind,
      minutes: input.kind === 'DELAY' ? input.minutes : null,
      place: input.kind === 'VENUE' ? input.place : null,
      text: input.text,
    }
    const [message] = await this.prisma.$transaction([
      this.prisma.tournamentMessage.create({
        data: {
          ...content,
          tournamentId,
          userId,
          audience: input.audience,
          eventLabel: event ? eventLabel(event) : null,
          slotAt,
          channels,
          bannerUntil: channels.includes('BANNER') ? bannerEnd(input.bannerFor, t.endsOn) : null,
          clientRef: input.clientRef,
          teamIds,
          sentAt: direct ? null : new Date(),
        },
      }),
      this.prisma.tournamentLog.create({
        data: {
          tournamentId,
          userId,
          action: 'message.sent',
          details: { ...content, channels, pairs: teamIds.length },
        },
      }),
    ])
    // Le bandeau est à l'écran tout de suite ; e-mails, SMS et notifications partent en tâche de fond
    this.live.publish(tournamentId, 'message', undefined, !message.bannerUntil)
    if (direct) await this.jobs.send(SEND_JOB, { messageId: message.id }, { key: message.id })
    return this.view(tournamentId)
  }

  /** Bandeau retiré avant l'heure (la pluie s'arrête). */
  async removeBanner(tournamentId: string, userId: string, messageId: string) {
    const { count } = await this.prisma.tournamentMessage.updateMany({
      where: { id: messageId, tournamentId, bannerUntil: { gt: new Date() } },
      data: { bannerUntil: new Date() },
    })
    if (count) {
      await this.prisma.tournamentLog.create({
        data: { tournamentId, userId, action: 'message.bannerRemoved' },
      })
      this.live.publish(tournamentId, 'message')
    }
    return this.view(tournamentId)
  }

  /**
   * Envoi en tâche de fond. Chaque paire traitée est notée : si l'API redémarre en route, la tâche
   * relancée reprend à la suivante. Un e-mail ou un SMS refusé est compté, sans arrêter les autres.
   */
  async deliver(messageId: string) {
    const m = await this.prisma.tournamentMessage.findUnique({
      where: { id: messageId },
      include: { tournament: true },
    })
    if (!m || m.sentAt) return
    const { tournament: t } = m
    const content: MessageContent = publicMessage(m)
    const url = t.status === 'DRAFT' ? null : `${this.env.APP_URL}/t/${t.code}`
    const regs = await this.registrations({
      event: { tournamentId: t.id },
      teamId: { in: m.teamIds },
    })
    if (m.channels.includes('PUSH') && m.pushes === null) {
      const devices = await this.notifications.teamDevices(recipientsOf(regs))
      const sent = await this.push.send(
        devices.map(({ device }) => {
          const locale = pickLocale(device.locale)
          return {
            device,
            note: {
              title: `${messageTitle(content.kind, locale)} · ${t.name}`,
              body: messageText(content, locale),
              ...(url && { url }),
            },
          }
        }),
      )
      const pushes = sent.filter(Boolean).length
      await this.prisma.tournamentMessage.update({ where: { id: m.id }, data: { pushes } })
    }
    const done = new Set(m.doneTeamIds)
    let smsIssue = m.smsIssue
    for (const r of recipientsOf(regs)) {
      if (done.has(r.teamId)) continue
      let emails = 0
      let sms = 0
      let failures = 0
      if (m.channels.includes('EMAIL'))
        for (const to of r.emails)
          try {
            await this.mail.send(
              tournamentMessageMail(to, { ...content, tournament: t.name, url }, r.locale),
            )
            emails++
          } catch (error) {
            // Le message d'erreur du SMTP contient l'adresse du joueur : seulement le code
            const code = (error as { responseCode?: number }).responseCode ?? 'inconnu'
            this.logger.error(`E-mail refusé (code ${code}), message ${m.id}`)
            failures++
          }
      if (m.channels.includes('SMS') && r.phone && !smsIssue) {
        const res = await this.sms.send(t.clubId, t.id, [
          { to: r.phone, text: messageSms(t.name, content, r.locale) },
        ])
        sms = res.sent
        smsIssue = res.reason
        if (!res.sent && !res.reason) failures++
      }
      await this.prisma.tournamentMessage.update({
        where: { id: m.id },
        data: {
          doneTeamIds: { push: r.teamId },
          emails: { increment: emails },
          sms: { increment: sms },
          failures: { increment: failures },
          smsIssue,
        },
      })
    }
    await this.prisma.tournamentMessage.update({
      where: { id: m.id },
      data: { sentAt: new Date() },
    })
    this.live.publish(t.id, 'message', undefined, true)
  }

  private registrations(where: Prisma.RegistrationWhereInput) {
    return this.prisma.registration.findMany({
      where: { status: PLAYING, forfeitedAt: null, ...where },
      select: {
        teamId: true,
        eventId: true,
        locale: true,
        checkedInAt: true,
        contactEmail: true,
        contactPhone: true,
        shares: { select: { email: true } },
        team: {
          select: {
            members: {
              select: { player: { select: { email: true, phone: true } } },
              orderBy: { position: 'asc' },
            },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    })
  }

  private async slotTeams(tournamentId: string, at: Date) {
    const matches = await this.prisma.match.findMany({
      where: { stage: { event: { tournamentId } }, scheduledAt: at, status: TO_PLAY },
      select: { teamAId: true, teamBId: true },
    })
    return matches.flatMap((m) => [m.teamAId, m.teamBId]).filter((x): x is string => !!x)
  }
}
