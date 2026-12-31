import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common'
import {
  DEFAULT_NOTIFICATION_PREFS,
  type Locale,
  type NotificationChannel,
  type NotificationKind,
  type NotificationLog,
  type NotificationPrefs,
  type NotificationType,
  notificationPrefsSchema,
  pickLocale,
  printName,
  translate,
  translateLabel,
} from '@padelja/shared'
import { loadEnv } from '../config/env'
import { Prisma, type Tournament } from '../generated/prisma/client'
import { type MailContent, MailService } from '../mail/mail.service'
import { PrismaService } from '../prisma/prisma.service'
import { eventLabel } from '../public/registration.mails'
import { type PushNote, PushService } from '../push/push.service'
import { SmsService } from '../sms/sms.service'
import { noticeMail, noticeSms } from './notifications.texts'
import { type Person, teamPeople } from './recipients'

const HOUR = 3_600_000
const DAY = 24 * HOUR
const CLOSED = new Set(['FINISHED', 'EXPORTED', 'ARCHIVED'])

/**
 * Un événement à annoncer. `text` est composé pour chaque personne : null, elle n'est pas concernée ;
 * sans personne, le texte vaut pour un appareil qui suit la paire sans compte.
 */
export type Notice = {
  tournamentId: string
  type: NotificationType
  kind: NotificationKind
  /** Les deux joueurs de cette paire… */
  teamId?: string
  /** …ou des comptes qui ne sont pas inscrits (suivi d'une épreuve complète). */
  users?: { userId: string; locale: Locale }[]
  /** Même clé = même événement : il n'est annoncé qu'une fois. */
  key?: string
  text: (locale: Locale, person?: Person) => (PushNote & { button?: string }) | null
  /** E-mail propre à cet événement ; sinon le texte de la notification, mis en page. */
  mail?: (to: string, locale: Locale, person: Person) => MailContent | null
  /** Canaux possibles pour cet événement, dans la limite des choix du joueur. */
  channels?: NotificationChannel[]
  /** SMS demandé par le JAP : un par paire, au premier joueur joignable qui n'a pas coupé ce type. */
  teamSms?: (locale: Locale) => string
}

export type NoticeResult = {
  push: number
  email: number
  sms: number
  smsIssue: 'NO_CREDITS' | 'NO_PHONE' | null
}
type Delivery = { recipient: string | null; channel: string; status: string }
type Known = Person & { userId: string | null; prefs: NotificationPrefs }

const off = (prefs: NotificationPrefs, type: NotificationType) =>
  !Object.values(prefs[type]).some(Boolean)

/**
 * Point de passage unique des notifications aux joueurs (PJA-141) : un événement donne un message,
 * envoyé en push (app et web), par e-mail et par SMS selon les choix de chaque joueur, puis noté au
 * journal du tournoi. Rien ne part après la fin du tournoi, sauf le résultat final.
 */
@Injectable()
export class NotificationsService implements OnModuleDestroy {
  private readonly env = loadEnv()
  private readonly logger = new Logger('Notifications')
  private readonly running = new Set<Promise<unknown>>()

  constructor(
    private readonly prisma: PrismaService,
    private readonly push: PushService,
    private readonly mail: MailService,
    private readonly sms: SmsService,
  ) {}

  // ---------- Envoi ----------

  /** Tâche de fond : l'action du JAP n'attend ni les textes ni les services d'envoi. */
  background(task: () => Promise<unknown>) {
    const p = task()
      .catch((error: unknown) => this.logger.error('Notification non envoyée', error))
      .finally(() => this.running.delete(p))
    this.running.add(p)
  }

  /** Attend les envois en cours (arrêt du serveur, tests). */
  async idle() {
    while (this.running.size) await Promise.all(this.running)
  }

  async onModuleDestroy() {
    await this.idle()
  }

  /** Annonce un événement ; ne lève jamais, un envoi raté est noté au journal. */
  async notify(notice: Notice): Promise<NoticeResult> {
    try {
      return await this.deliver(notice)
    } catch (error) {
      this.logger.error(`${notice.kind} non envoyé`, error)
      return { push: 0, email: 0, sms: 0, smsIssue: null }
    }
  }

  private async deliver(notice: Notice): Promise<NoticeResult> {
    const nothing: NoticeResult = { push: 0, email: 0, sms: 0, smsIssue: null }
    const t = await this.prisma.tournament.findUnique({ where: { id: notice.tournamentId } })
    if (!t || !stillOpen(t, notice.kind)) return nothing
    const logId = await this.claim(notice)
    if (!logId) return nothing

    const { type } = notice
    const channels = notice.channels ?? ['push', 'email', 'sms']
    const allowed = (prefs: NotificationPrefs, channel: NotificationChannel) =>
      channels.includes(channel) && prefs[type][channel]
    const people = await this.people(notice)
    const log: (Delivery & { person?: Known })[] = []

    // Push : appareils des comptes, et appareils qui suivent la paire depuis le lien de convocation
    const devices = channels.includes('push') ? await this.devices(notice, people) : []
    const pushes = devices.flatMap(({ user, ...device }) => {
      if (user && !allowed(prefsOf(user.notificationPreferences?.prefs), 'push')) return []
      const person = people.find((p) => p.userId && p.userId === device.userId)
      const text = notice.text(pickLocale(device.locale), person)
      if (!text) return []
      const { button: _, ...note } = text
      return [{ device, note, person }]
    })
    const accepted = await this.push.send(pushes)
    for (const [i, x] of pushes.entries())
      log.push({
        recipient: x.person?.name ?? null,
        channel: 'PUSH',
        status: accepted[i] ? 'SENT' : 'FAILED',
        person: x.person,
      })

    const mailed = new Set<string>()
    for (const p of people) {
      if (!p.email || mailed.has(p.email) || !allowed(p.prefs, 'email')) continue
      const text = notice.text(p.locale, p)
      if (!text) continue
      mailed.add(p.email)
      const content =
        notice.mail?.(p.email, p.locale, p) ??
        noticeMail(p.email, { tournament: t.name, ...text, appUrl: this.env.APP_URL }, p.locale)
      const sent = await this.mail.send(content).then(
        () => true,
        (error: unknown) => {
          this.logger.error(`E-mail ${notice.kind} non envoyé`, error)
          return false
        },
      )
      log.push({
        recipient: p.name,
        channel: 'EMAIL',
        status: sent ? 'SENT' : 'FAILED',
        person: p,
      })
    }

    // SMS du joueur : seulement si le club accepte d'en payer pour ce tournoi
    let smsIssue: NoticeResult['smsIssue'] = null
    const texts: { person: Known; text: string }[] = []
    if (notice.teamSms) {
      const person = people.find((p) => p.phone && !off(p.prefs, type))
      if (person) texts.push({ person, text: notice.teamSms(person.locale) })
      else smsIssue = 'NO_PHONE'
    } else if (t.smsMatchCalls)
      for (const p of people) {
        const text = p.phone && allowed(p.prefs, 'sms') ? notice.text(p.locale, p) : null
        if (text) texts.push({ person: p, text: noticeSms(t.name, text) })
      }
    for (const { person, text } of texts) {
      const r = await this.sms.send(t.clubId, t.id, [{ to: person.phone, text }])
      smsIssue ??= r.reason
      log.push({
        recipient: person.name,
        channel: 'SMS',
        status: r.sent ? 'SENT' : 'FAILED',
        person,
      })
    }

    // Joueur que rien n'a atteint : le JAP doit le voir. Le contact en plus des joueurs n'est pas compté.
    for (const p of people) {
      if (!p.name || log.some((d) => d.person === p) || !notice.text(p.locale, p)) continue
      log.push({
        recipient: p.name,
        channel: 'NONE',
        status: off(p.prefs, type) ? 'OPTED_OUT' : p.email ? 'NO_DEVICE' : 'UNREACHABLE',
      })
    }
    await this.prisma.notificationDelivery.createMany({
      data: log.map(({ person: _, ...d }) => ({ ...d, notificationId: logId })),
    })
    const count = (channel: string) =>
      log.filter((d) => d.channel === channel && d.status === 'SENT').length
    return { push: count('PUSH'), email: count('EMAIL'), sms: count('SMS'), smsIssue }
  }

  /** Ligne du journal ; null si cet événement a déjà été annoncé. */
  private async claim({ tournamentId, teamId, type, kind, key }: Notice) {
    try {
      const { id } = await this.prisma.notification.create({
        data: { tournamentId, teamId, type, kind, key },
      })
      return id
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
        return null
      throw error
    }
  }

  /**
   * Appareils de chaque paire pour un message du JA (PJA-124) : comptes rattachés à ses adresses, et
   * appareils qui la suivent sans compte. Un appareil n'est compté qu'une fois.
   */
  async teamDevices(teams: { teamId: string; emails: string[] }[]) {
    const rows = await this.prisma.pushToken.findMany({
      where: {
        AND: [
          {
            OR: [
              { teamId: { in: teams.map((t) => t.teamId) } },
              { user: { email: { in: teams.flatMap((t) => t.emails), mode: 'insensitive' } } },
            ],
          },
          { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
        ],
      },
      include: { user: { select: { email: true } } },
    })
    return rows.map(({ user, ...device }) => ({
      device,
      teamId:
        teams.find((t) => user && t.emails.includes(user.email.toLowerCase()))?.teamId ??
        device.teamId,
    }))
  }

  private devices({ teamId }: Notice, people: Known[]) {
    const users = people.flatMap((p) => (p.userId ? [p.userId] : []))
    return this.prisma.pushToken.findMany({
      where: {
        AND: [
          { OR: [...(teamId ? [{ teamId }] : []), { userId: { in: users } }] },
          { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
        ],
      },
      include: { user: { select: { notificationPreferences: true } } },
    })
  }

  /** Personnes concernées, avec leur compte (rattaché par l'e-mail) et leurs réglages. */
  private async people({ teamId, users, tournamentId }: Notice): Promise<Known[]> {
    if (users) {
      const accounts = await this.prisma.user.findMany({
        where: { id: { in: users.map((u) => u.userId) } },
        include: { notificationPreferences: true },
      })
      return accounts.map((u) => ({
        // Pas inscrit au tournoi : son nom n'a pas à apparaître chez le JAP
        name: null,
        playerId: null,
        email: u.email,
        phone: null,
        locale: users.find((x) => x.userId === u.id)?.locale ?? 'fr',
        contact: false,
        payToken: null,
        userId: u.id,
        prefs: prefsOf(u.notificationPreferences?.prefs),
      }))
    }
    if (!teamId) return []
    const team = await this.prisma.team.findUniqueOrThrow({
      where: { id: teamId },
      include: {
        members: { include: { player: true } },
        registrations: { where: { event: { tournamentId } }, include: { shares: true } },
      },
    })
    const people = teamPeople(team.members, team.registrations[0])
    const accounts = await this.prisma.user.findMany({
      where: {
        email: { in: people.flatMap((p) => (p.email ? [p.email] : [])), mode: 'insensitive' },
      },
      include: { notificationPreferences: true },
    })
    return people.map((p) => {
      const account = accounts.find((u) => u.email.toLowerCase() === p.email)
      return {
        ...p,
        userId: account?.id ?? null,
        prefs: prefsOf(account?.notificationPreferences?.prefs),
      }
    })
  }

  // ---------- Place libérée dans une épreuve suivie ----------

  /**
   * Épreuve repassée sous son plafond sans paire en attente : les joueurs qui la suivent sont prévenus,
   * une seule fois. Appelé après tout changement des inscriptions ou du plafond.
   */
  async spotFreed(eventId: string) {
    if (!(await this.prisma.spotWatch.count({ where: { eventId } }))) return
    const event = await this.freeEvent(eventId)
    if (!event) return
    // Effacés et lus d'un bloc : deux désistements en même temps n'envoient pas deux messages
    const watches = await this.prisma.$queryRaw<{ userId: string; locale: string }[]>`
      DELETE FROM "SpotWatch" WHERE "eventId" = ${eventId} RETURNING "userId", "locale"`
    if (!watches.length) return
    const url = `${this.env.APP_URL}/inscription/${event.tournament.code}?event=${eventId}`
    await this.notify({
      tournamentId: event.tournamentId,
      type: 'SPOT',
      kind: 'SPOT_OPEN',
      users: watches.map((w) => ({ userId: w.userId, locale: pickLocale(w.locale) })),
      text: (locale) => ({
        title: translate(locale, 'notif.spotOpen.title'),
        body: translate(locale, 'notif.spotOpen.body', {
          tournament: event.tournament.name,
          event: translateLabel(locale, eventLabel(event)),
        }),
        url,
        button: translate(locale, 'notif.spotOpen.button'),
        tag: `spot:${eventId}`,
      }),
    })
  }

  /** L'épreuve si une place y est libre pour une nouvelle paire, sinon null. */
  private async freeEvent(eventId: string) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      include: { tournament: true, registrations: { select: { status: true } } },
    })
    if (event?.tournament.status !== 'REGISTRATION_OPEN' || event.tournament.deletedAt) return null
    if (event.cancelledAt) return null
    if (event.registrationClosesAt && event.registrationClosesAt < new Date()) return null
    const taken = event.registrations.filter(
      (r) => r.status === 'CONFIRMED' || r.status === 'WILDCARD',
    ).length
    const waiting = event.registrations.some((r) => r.status === 'WAITLIST')
    return !waiting && taken < event.maxTeams - event.blockedSpots ? event : null
  }

  async watches(userId: string) {
    const rows = await this.prisma.spotWatch.findMany({ where: { userId } })
    return { eventIds: rows.map((r) => r.eventId) }
  }

  async watch(userId: string, eventId: string, locale: Locale) {
    await this.prisma.spotWatch.upsert({
      where: { eventId_userId: { eventId, userId } },
      update: { locale },
      create: { eventId, userId, locale },
    })
    // Place libérée pendant que la page était ouverte : prévenu tout de suite
    this.background(() => this.spotFreed(eventId))
    return { eventIds: [...new Set([...(await this.watches(userId)).eventIds, eventId])] }
  }

  async unwatch(userId: string, eventId: string) {
    await this.prisma.spotWatch.deleteMany({ where: { userId, eventId } })
    return this.watches(userId)
  }

  // ---------- Réglages du joueur et journal du JAP ----------

  async mine(userId: string) {
    const [row, devices] = await Promise.all([
      this.prisma.notificationPreferences.findUnique({ where: { userId } }),
      this.prisma.pushToken.count({ where: { userId } }),
    ])
    return { prefs: prefsOf(row?.prefs), devices }
  }

  async setPrefs(userId: string, prefs: NotificationPrefs) {
    await this.prisma.notificationPreferences.upsert({
      where: { userId },
      update: { prefs },
      create: { userId, prefs },
    })
    return this.mine(userId)
  }

  /** Qui a été prévenu, par quel canal, du plus récent au plus ancien. */
  async log(tournamentId: string): Promise<NotificationLog> {
    const rows = await this.prisma.notification.findMany({
      where: { tournamentId },
      include: { deliveries: true },
      orderBy: { createdAt: 'desc' },
      take: 200,
    })
    const teams = await this.prisma.team.findMany({
      where: { id: { in: rows.flatMap((r) => (r.teamId ? [r.teamId] : [])) } },
      include: { members: { include: { player: true }, orderBy: { position: 'asc' } } },
    })
    const names = new Map(
      teams.map((x) => [x.id, x.members.map((m) => printName(m.player, false)).join(' / ')]),
    )
    return rows.map((r) => ({
      id: r.id,
      at: r.createdAt.toISOString(),
      kind: r.kind as NotificationKind,
      team: (r.teamId && names.get(r.teamId)) || null,
      deliveries: r.deliveries.map((d) => ({
        recipient: d.recipient,
        channel: d.channel as NotificationLog[number]['deliveries'][number]['channel'],
        status: d.status as NotificationLog[number]['deliveries'][number]['status'],
      })),
    }))
  }
}

/** Réglages enregistrés, ou ceux par défaut (joueur sans compte ou qui n'a rien changé). */
const prefsOf = (saved: unknown): NotificationPrefs => {
  const parsed = notificationPrefsSchema.safeParse(saved)
  return parsed.success ? parsed.data : DEFAULT_NOTIFICATION_PREFS
}

/**
 * Tournoi terminé : plus rien ne part, même une correction de score. Le lendemain à l'aube compte encore
 * pour une finale jouée tard. Le résultat final part jusqu'à une semaine après.
 */
function stillOpen(t: Tournament, kind: NotificationKind, now = Date.now()) {
  if (t.deletedAt || t.status === 'ARCHIVED' || t.status === 'CANCELLED') return false
  if (kind === 'FINAL') return now < t.endsOn.getTime() + 8 * DAY
  return !CLOSED.has(t.status) && now < t.endsOn.getTime() + 30 * HOUR
}
