import { Injectable, Logger, type OnModuleInit } from '@nestjs/common'
import { ON_SITE_METHODS, pickLocale, printName } from '@padelja/shared'
import { loadEnv } from '../config/env'
import { JobsService } from '../jobs/jobs.service'
import { MailService } from '../mail/mail.service'
import { PrismaService } from '../prisma/prisma.service'
import { eventLabel } from '../public/registration.mails'
import { SmsService, toMsisdn } from '../sms/sms.service'
import { type NoticeKind, noticeMail, noticeSms } from './cancellation.mails'

const NOTICE_JOB = 'cancellation.notice'
type Notice = {
  tournamentId: string
  userId: string | null
  kind: NoticeKind
  registrationIds: string[]
  reason: string | null
  sms: boolean
  /** Joueur qui vient de se désister : il n'a pas besoin du message. */
  exceptShareId?: string
}

/** E-mails et SMS d'une annulation ou d'un report, un message par joueur, dans sa langue. */
@Injectable()
export class NoticesService implements OnModuleInit {
  private readonly logger = new Logger('Annulation')
  private readonly appUrl = loadEnv().APP_URL

  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: JobsService,
    private readonly mail: MailService,
    private readonly sms: SmsService,
  ) {}

  async onModuleInit() {
    await this.jobs.handle<Notice>(NOTICE_JOB, (n) => this.send(n))
  }

  async queue(notice: Notice) {
    await this.jobs.send(NOTICE_JOB, notice)
  }

  /** Un envoi raté est compté, jamais levé : rejouer la tâche écrirait deux fois aux autres joueurs. */
  async send(n: Notice) {
    const t = await this.prisma.tournament.findUnique({
      where: { id: n.tournamentId },
      include: { club: true },
    })
    if (!t) return
    const regs = await this.prisma.registration.findMany({
      where: { id: { in: n.registrationIds } },
      include: {
        event: true,
        payments: true,
        shares: true,
        team: { include: { members: { include: { player: true }, orderBy: { position: 'asc' } } } },
      },
      orderBy: { createdAt: 'asc' },
    })
    const count = { emails: 0, emailsFailed: 0, sms: 0, noCredits: false }
    const unreachable: string[] = []
    const texts: { to: string; text: string }[] = []
    for (const r of regs) {
      const locale = pickLocale(r.locale)
      const names = r.team.members.map((m) => printName(m.player, false)).join(' / ')
      const publicUrl = `${this.appUrl}/t/${t.code}`
      const manageUrl = r.manageToken
        ? `${this.appUrl}/inscription/gerer/${r.manageToken}`
        : publicUrl
      // Report : chacun répond depuis le lien de sa part
      const emails = new Map<string, string>()
      const phones = new Map<string, string>()
      let skipped: string | undefined
      for (const { player } of r.team.members) {
        const share = r.shares.find((s) => s.playerId === player.id)
        const email = (share?.email ?? player.email)?.toLowerCase()
        if (share && share.id === n.exceptShareId) {
          skipped = email
          continue
        }
        const url =
          n.kind === 'POSTPONED' && share
            ? `${this.appUrl}/inscription/payer/${share.payToken}`
            : publicUrl
        const phone = toMsisdn(player.phone)
        if (email && !emails.has(email)) emails.set(email, url)
        if (phone && !phones.has(phone)) phones.set(phone, url)
      }
      const contact = r.contactEmail?.toLowerCase()
      const url = n.kind === 'POSTPONED' ? manageUrl : publicUrl
      if (contact && contact !== skipped && !emails.has(contact)) emails.set(contact, url)
      const contactPhone = toMsisdn(r.contactPhone)
      if (contactPhone && !phones.has(contactPhone)) phones.set(contactPhone, url)
      if (!emails.size && !phones.size && n.kind !== 'PARTNER_OUT') unreachable.push(names)

      const paid = {
        online: r.payments.some((p) => p.refundDueAt),
        onSite: r.payments.some(
          (p) =>
            (ON_SITE_METHODS as readonly string[]).includes(p.method) &&
            ['SUCCEEDED', 'PARTIALLY_REFUNDED'].includes(p.status),
        ),
      }
      const about = {
        kind: n.kind,
        tournament: t.name,
        club: t.club.name,
        event: eventLabel(r.event),
        players: r.team.members.map((m) => `${m.player.firstName} ${m.player.lastName}`),
        reason: n.reason,
        from: t.postponedFrom,
        startsOn: t.startsOn,
        endsOn: t.endsOn,
        paid,
      }
      for (const [to, link] of emails)
        await this.mail.send(noticeMail(to, { ...about, url: link }, locale)).then(
          () => count.emails++,
          (error) => {
            count.emailsFailed++
            this.logger.error('Message d’annulation non envoyé', error)
          },
        )
      for (const [to, link] of phones)
        texts.push({ to, text: noticeSms({ ...about, url: link }, locale) })
    }
    if (n.sms) {
      const r = await this.sms.send(t.clubId, t.id, texts).catch((error) => {
        this.logger.error('SMS d’annulation non envoyés', error)
        return { sent: 0, reason: null }
      })
      count.sms = r.sent
      count.noCredits = r.reason === 'NO_CREDITS'
    }
    if (n.kind !== 'PARTNER_OUT')
      await this.prisma.tournamentLog.create({
        data: {
          tournamentId: t.id,
          userId: n.userId,
          action: 'players.notified',
          details: { ...count, unreachable },
        },
      })
  }
}
