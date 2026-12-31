import { createHash } from 'node:crypto'
import { Injectable, Logger, NotFoundException } from '@nestjs/common'
import type { Locale, PushSubscriptionInput } from '@padelja/shared'
import webpush, { WebPushError } from 'web-push'
import { loadEnv } from '../config/env'
import type { PushToken } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'

/** Notification prête pour un appareil. */
export type PushNote = {
  title: string
  body: string
  /** Page ouverte au toucher. */
  url?: string
  /** Même étiquette : la nouvelle notification remplace l'ancienne (horaire changé deux fois…). */
  tag?: string
  /** Durée de vie en secondes si l'appareil est éteint ; un appel de match ne sert plus une heure après. */
  ttl?: number
  /** « Je confirme » / « Je ne peux pas » depuis la notification. */
  respond?: {
    id: string
    /** Adresse de l'API qui reçoit la réponse. */
    url: string
    /** Horaire annoncé : une réponse à un horaire dépassé est refusée. */
    at: string
    confirm: string
    decline: string
    confirmed: string
    declined: string
    failed: string
  }
}

type ExpoMessage = {
  to: string
  title: string
  body: string
  data?: Record<string, string>
  categoryId?: string
  ttl?: number
}
type ExpoTicket = { status: string; details?: { error?: string } }

const DAY = 86_400
const TIMEOUT_MS = 10_000

/**
 * Envoi aux appareils : app native (PJA-61) par le service Expo, qui relaie vers APNs et FCM ; navigateur
 * et app web installée (PJA-141) par Web Push, signé avec les clés VAPID du serveur.
 */
@Injectable()
export class PushService {
  private readonly env = loadEnv()
  private readonly logger = new Logger('Push')

  constructor(private readonly prisma: PrismaService) {}

  /** Clé publique donnée au navigateur pour s'abonner ; null : push web pas configuré. */
  get webKey() {
    return this.env.VAPID_PRIVATE_KEY ? (this.env.VAPID_PUBLIC_KEY ?? null) : null
  }

  /** Abonnement sans compte depuis la page « ma paire » ; expire le lendemain de la fin du tournoi. */
  async subscribe(convocationId: string, input: PushSubscriptionInput, locale: Locale) {
    const c = await this.prisma.convocation.findUnique({
      where: { id: convocationId },
      include: { tournament: true },
    })
    if (!c) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Convocation introuvable' })
    const expiresAt = new Date(c.tournament.endsOn.getTime() + 2 * DAY * 1000)
    const current = await this.prisma.pushToken.findUnique({ where: { token: input.token } })
    const data = {
      ...device(input, locale),
      teamId: c.teamId,
      // Appareil déjà lié à un compte : il ne s'éteint pas avec ce tournoi
      expiresAt: current?.userId ? null : expiresAt,
    }
    await this.prisma.pushToken.upsert({
      where: { token: input.token },
      update: data,
      create: { token: input.token, ...data },
    })
  }

  /** Appareil lié au compte joueur : prévenu pour tous ses tournois, sans date de fin. */
  async subscribeAccount(userId: string, input: PushSubscriptionInput, locale: Locale) {
    const data = { ...device(input, locale), userId, expiresAt: null }
    await this.prisma.pushToken.upsert({
      where: { token: input.token },
      update: data,
      create: { token: input.token, ...data },
    })
  }

  async unsubscribe(token: string) {
    await this.prisma.pushToken.deleteMany({ where: { token } })
  }

  /**
   * Envoie à chaque appareil et dit lesquels ont accepté. Un abonnement révoqué (app désinstallée,
   * permission retirée) est supprimé. Ne lève jamais : un envoi raté n'empêche pas l'action du JAP.
   */
  async send(items: { device: PushToken; note: PushNote }[]): Promise<boolean[]> {
    const native = items.filter((x) => x.device.platform !== 'web')
    const web = items.filter((x) => x.device.platform === 'web')
    const ok = new Set<string>()
    const dead: string[] = []
    await Promise.all([
      native.length
        ? this.transport(native.map(({ device, note }) => expoMessage(device.token, note)))
            .then((tickets) =>
              tickets.forEach((t, i) => {
                const token = native[i]?.device.token ?? ''
                if (t.status === 'ok') ok.add(token)
                if (t.details?.error === 'DeviceNotRegistered') dead.push(token)
              }),
            )
            .catch((error: unknown) => this.logger.error('Service push injoignable', error))
        : null,
      ...web.map(async ({ device, note }) => {
        try {
          await this.webTransport(device, note)
          ok.add(device.token)
        } catch (error) {
          const status = error instanceof WebPushError ? error.statusCode : null
          if (status === 404 || status === 410) dead.push(device.token)
          else this.logger.error(`Push web refusé (${status ?? 'injoignable'})`)
        }
      }),
    ])
    if (dead.length)
      await this.prisma.pushToken
        .deleteMany({ where: { token: { in: dead } } })
        .catch((error: unknown) => this.logger.error('Abonnements révoqués non effacés', error))
    return items.map((x) => ok.has(x.device.token))
  }

  /** Envoi groupé à l'API Expo (100 messages par requête au plus). */
  async transport(messages: ExpoMessage[]) {
    const tickets: ExpoTicket[] = []
    for (let i = 0; i < messages.length; i += 100) {
      const res = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
          ...(this.env.EXPO_ACCESS_TOKEN && {
            authorization: `Bearer ${this.env.EXPO_ACCESS_TOKEN}`,
          }),
        },
        body: JSON.stringify(messages.slice(i, i + 100).map((m) => ({ ...m, sound: 'default' }))),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
      const json = (await res.json()) as { data?: ExpoTicket[] }
      tickets.push(...(json.data ?? []))
    }
    return tickets
  }

  /** Envoi chiffré au service push du navigateur ; lève une `WebPushError` s'il refuse. */
  async webTransport(device: PushToken, note: PushNote): Promise<void> {
    const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, MAIL_FROM } = this.env
    if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) throw new Error('Clés VAPID absentes')
    await webpush.sendNotification(
      {
        endpoint: device.token,
        keys: { p256dh: device.p256dh ?? '', auth: device.auth ?? '' },
      },
      JSON.stringify(note),
      {
        vapidDetails: {
          subject: VAPID_SUBJECT ?? `mailto:${MAIL_FROM.match(/<(.+)>/)?.[1] ?? MAIL_FROM}`,
          publicKey: VAPID_PUBLIC_KEY,
          privateKey: VAPID_PRIVATE_KEY,
        },
        TTL: note.ttl ?? DAY,
        urgency: 'high',
        timeout: TIMEOUT_MS,
        // Appareil éteint : seule la dernière notification d'une même étiquette est gardée
        ...(note.tag && {
          topic: createHash('sha256').update(note.tag).digest('base64url').slice(0, 32),
        }),
      },
    )
  }

  /** Purge quotidienne : aucun abonnement sans compte conservé après la fin du tournoi. */
  purgeExpired(now = new Date()) {
    return this.prisma.pushToken.deleteMany({ where: { expiresAt: { lt: now } } })
  }
}

const device = (input: PushSubscriptionInput, locale: Locale) => ({
  platform: input.platform,
  p256dh: input.platform === 'web' ? input.keys.p256dh : null,
  auth: input.platform === 'web' ? input.keys.auth : null,
  locale,
})

const expoMessage = (to: string, note: PushNote): ExpoMessage => {
  const data = {
    ...(note.url && { url: note.url }),
    ...(note.respond && { convocationId: note.respond.id, at: note.respond.at }),
  }
  return {
    to,
    title: note.title,
    body: note.body,
    ...(Object.keys(data).length && { data }),
    // Boutons déclarés dans l'app (apps/app/src/lib/push.ts)
    ...(note.respond && { categoryId: 'convocation' }),
    ...(note.ttl && { ttl: note.ttl }),
  }
}
