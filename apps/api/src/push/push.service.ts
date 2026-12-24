import { Injectable, Logger, NotFoundException } from '@nestjs/common'
import { type Locale, pickLocale } from '@padelja/shared'
import { loadEnv } from '../config/env'
import { PrismaService } from '../prisma/prisma.service'

type Message = { to: string; title: string; body: string; data?: Record<string, string> }

/**
 * Push natif (PJA-61) via le service Expo, qui relaie vers APNs (iOS) et FCM (Android).
 * Un jeton suit une paire pour un tournoi, sans compte, et expire le lendemain de la fin du tournoi.
 */
@Injectable()
export class PushService {
  private readonly env = loadEnv()
  private readonly logger = new Logger('Push')

  constructor(private readonly prisma: PrismaService) {}

  /** Abonnement depuis la page « ma paire » (lien de convocation). */
  async subscribe(convocationId: string, token: string, platform: string, locale: Locale) {
    const c = await this.prisma.convocation.findUnique({
      where: { id: convocationId },
      include: { tournament: true },
    })
    if (!c) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Convocation introuvable' })
    const expiresAt = new Date(c.tournament.endsOn.getTime() + 2 * 86_400_000)
    await this.prisma.pushToken.upsert({
      where: { token },
      update: { teamId: c.teamId, platform, locale, expiresAt },
      create: { token, teamId: c.teamId, platform, locale, expiresAt },
    })
  }

  async unsubscribe(token: string) {
    await this.prisma.pushToken.deleteMany({ where: { token } })
  }

  /** Notifie les appareils qui suivent ces paires, chacun dans sa langue ; un échec n'empêche jamais l'action du JAP. */
  async notifyTeams(
    teamIds: string[],
    text: (locale: Locale) => { title: string; body: string },
    url?: string,
  ) {
    const tokens = await this.prisma.pushToken.findMany({
      where: {
        teamId: { in: teamIds },
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
    })
    if (!tokens.length) return 0
    const messages = tokens.map((t) => ({
      to: t.token,
      ...text(pickLocale(t.locale)),
      ...(url && { data: { url } }),
    }))
    const tickets = await this.transport(messages).catch((error: unknown) => {
      this.logger.error('Service push injoignable', error)
      return []
    })
    // Appareil désinstallé ou jeton révoqué : on l'oublie
    const dead = tickets.flatMap((t, i) =>
      t.details?.error === 'DeviceNotRegistered' ? [messages[i]?.to ?? ''] : [],
    )
    if (dead.length) await this.prisma.pushToken.deleteMany({ where: { token: { in: dead } } })
    return tickets.filter((t) => t.status === 'ok').length
  }

  /** Envoi groupé à l'API Expo (100 messages par requête au plus). */
  async transport(messages: Message[]) {
    const tickets: { status: string; details?: { error?: string } }[] = []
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
      })
      const json = (await res.json()) as { data?: typeof tickets }
      tickets.push(...(json.data ?? []))
    }
    return tickets
  }

  /** Purge quotidienne : aucun abonnement conservé après la fin du tournoi. */
  purgeExpired(now = new Date()) {
    return this.prisma.pushToken.deleteMany({ where: { expiresAt: { lt: now } } })
  }
}
