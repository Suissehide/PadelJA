import { Injectable, Logger, UnauthorizedException } from '@nestjs/common'
import { mailKit } from '@padelja/shared'
import { loadEnv } from '../config/env'
import { MailService } from '../mail/mail.service'
import { PrismaService } from '../prisma/prisma.service'

/** Seuil d'alerte au club : il reste de quoi convoquer un petit tableau. */
const LOW_CREDITS = 20
/** Statuts numériques des accusés SMSFactor : 3 = reçu ; 2, 4 à 12 = échec ; 0 et 1 = en route. */
const DELIVERED = 3
const FAILED = new Set([2, 4, 5, 6, 7, 9, 11, 12])

/** Numéro français ou international vers le format du fournisseur (33612345678) ; null s'il est invalide. */
export function toMsisdn(phone: string | null | undefined) {
  const digits = (phone ?? '')
    .replace(/[^\d+]/g, '')
    .replace(/^\+/, '')
    .replace(/^00/, '')
  if (/^0[67]\d{8}$/.test(digits)) return `33${digits.slice(1)}`
  if (/^0[1-9]\d{8}$/.test(digits)) return null // fixe : pas de SMS
  return /^\d{10,15}$/.test(digits) ? digits : null
}

/**
 * SMS (PJA-60), fournisseur SMSFactor (français, API simple, expéditeur personnalisé, accusés par webhook).
 * Chaque SMS décompte un crédit du club avant l'envoi : crédits épuisés = rien ne part, le club est alerté.
 * Sans SMS_TOKEN (dev), les SMS sont écrits dans le journal de l'API au lieu de partir.
 */
@Injectable()
export class SmsService {
  private readonly env = loadEnv()
  private readonly logger = new Logger('Sms')

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  /** Envoie à chaque numéro valide ; renvoie le nombre parti et, s'il en manque, la raison. */
  async send(
    clubId: string,
    tournamentId: string | null,
    messages: { to: string | null; text: string }[],
  ) {
    let sent = 0
    for (const m of messages) {
      const to = toMsisdn(m.to)
      if (!to) continue
      const { count } = await this.prisma.club.updateMany({
        where: { id: clubId, smsCredits: { gte: 1 } },
        data: { smsCredits: { decrement: 1 } },
      })
      if (!count) {
        await this.alert(clubId, 0)
        return { sent, reason: 'NO_CREDITS' as const }
      }
      const text = m.text.slice(0, 160)
      const msg = await this.prisma.smsMessage.create({ data: { clubId, tournamentId, to, text } })
      if (await this.deliver(msg.id, to, text)) sent++
      else
        await Promise.all([
          this.prisma.smsMessage.update({ where: { id: msg.id }, data: { status: 'FAILED' } }),
          // Refusé par le fournisseur avant envoi : crédit rendu
          this.prisma.club.update({
            where: { id: clubId },
            data: { smsCredits: { increment: 1 } },
          }),
        ])
    }
    const club = await this.prisma.club.findUnique({ where: { id: clubId } })
    if (club && club.smsCredits <= LOW_CREDITS) await this.alert(clubId, club.smsCredits)
    return { sent, reason: null }
  }

  private async deliver(id: string, to: string, text: string) {
    if (!this.env.SMS_TOKEN) {
      this.logger.log(`SMS (dev, non envoyé) → ${to} : ${text}`)
      return true
    }
    const params = new URLSearchParams({ to, text, gsmsmsid: id, pushtype: 'alert' })
    if (this.env.SMS_SENDER) params.set('sender', this.env.SMS_SENDER)
    try {
      const res = await fetch(`https://api.smsfactor.com/send?${params}`, {
        headers: { Accept: 'application/json', Authorization: `Bearer ${this.env.SMS_TOKEN}` },
      })
      const body = (await res.json()) as { status?: number; message?: string; sent?: number }
      // -8 : campagne en modération, le SMS part quand même (ne pas renvoyer)
      if ((body.status === 1 && body.sent) || body.status === -8) return true
      this.logger.error(`SMS refusé (${body.status}) : ${body.message}`)
    } catch (error) {
      this.logger.error('Fournisseur SMS injoignable', error)
    }
    return false
  }

  /** Solde bas ou épuisé : un e-mail aux admins du club, au plus une fois par jour. */
  private async alert(clubId: string, credits: number) {
    const since = new Date(Date.now() - 86_400_000)
    const { count } = await this.prisma.club.updateMany({
      where: { id: clubId, OR: [{ smsAlertAt: null }, { smsAlertAt: { lt: since } }] },
      data: { smsAlertAt: new Date() },
    })
    if (!count) return
    const admins = await this.prisma.membership.findMany({
      where: { clubId, role: 'ADMIN' },
      select: { user: { select: { email: true } } },
    })
    if (!admins.length) return
    const text = credits
      ? `Il reste ${credits} crédits SMS à ton club sur Padel JA. Recharge-les avant le prochain tournoi.`
      : 'Ton club n’a plus de crédits SMS sur Padel JA : les convocations et appels de match par SMS ne partent plus. Les e-mails continuent.'
    await this.mail
      .send({
        to: admins.map((a) => a.user.email).join(', '),
        subject: 'Crédits SMS Padel JA',
        text,
        html: mailKit.mailPage({
          title: credits ? 'Crédits SMS bas' : 'Plus de crédits SMS',
          preheader: text,
          body: `${mailKit.board(String(credits), credits > 1 ? 'crédits SMS restants' : 'crédit SMS restant', { tone: 'alerte' })}
${mailKit.p(mailKit.esc(text))}`,
          footer: 'Tu reçois cet e-mail parce que tu es administrateur du club.',
        }),
      })
      .catch((error) => this.logger.error('Alerte crédits SMS non envoyée', error))
  }

  /** Accusé de réception SMSFactor (POST JSON) ; signé par l'en-tête X-SMSFactor-Signature. */
  async receipt(signature: string | undefined, body: { message_id?: string; status?: number }) {
    if (!this.env.SMS_WEBHOOK_SIGNATURE || signature !== this.env.SMS_WEBHOOK_SIGNATURE)
      throw new UnauthorizedException({ code: 'BAD_SIGNATURE', message: 'Signature invalide' })
    const status =
      body.status === DELIVERED ? 'DELIVERED' : FAILED.has(body.status ?? -1) ? 'FAILED' : null
    if (body.message_id && status)
      await this.prisma.smsMessage.updateMany({ where: { id: body.message_id }, data: { status } })
  }

  /** Coût du tournoi : SMS partis (1 crédit chacun), reçus, en échec. */
  async stats(tournamentId: string) {
    const rows = await this.prisma.smsMessage.groupBy({
      by: ['status'],
      where: { tournamentId },
      _count: true,
    })
    const n = (s: string) => rows.find((r) => r.status === s)?._count ?? 0
    return { sent: n('SENT') + n('DELIVERED'), delivered: n('DELIVERED'), failed: n('FAILED') }
  }
}
