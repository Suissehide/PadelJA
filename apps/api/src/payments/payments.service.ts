import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common'
import Stripe from 'stripe'
import { loadEnv } from '../config/env'
import { MailService } from '../mail/mail.service'
import { PrismaService } from '../prisma/prisma.service'
import { eventLabel } from '../public/registration.mails'
import { RegistrationsService } from '../registrations/registrations.service'
import { amountDue, isPayable } from './payable'
import { receiptMail } from './payments.mails'

const conflict = (code: string, message: string) => new ConflictException({ code, message })

/**
 * Stripe Connect (PJA-56) : le club est le marchand (compte Standard, charges directes), Padel JA
 * prélève sa commission d'application. Le paiement se fait sur Stripe Checkout (CB, Apple Pay,
 * Google Pay) ; les webhooks signés valident l'inscription, de façon idempotente.
 */
@Injectable()
export class PaymentsService {
  private readonly logger = new Logger('Paiements')
  private readonly env = loadEnv()
  private stripe?: Stripe

  constructor(
    private readonly prisma: PrismaService,
    private readonly registrations: RegistrationsService,
    private readonly mail: MailService,
  ) {}

  private client() {
    const key = this.env.STRIPE_SECRET_KEY
    if (!key) throw conflict('PAYMENTS_DISABLED', 'Le paiement en ligne n’est pas configuré')
    this.stripe ??= new Stripe(key)
    return this.stripe
  }

  // ---------- Espace club ----------

  async status(clubId: string) {
    let club = await this.club(clubId)
    if (club.stripeAccountId && this.env.STRIPE_SECRET_KEY) {
      const account = await this.client().accounts.retrieve(club.stripeAccountId)
      if (account.charges_enabled !== club.stripeChargesEnabled)
        club = await this.prisma.club.update({
          where: { id: clubId },
          data: { stripeChargesEnabled: account.charges_enabled },
        })
    }
    return {
      available: !!this.env.STRIPE_SECRET_KEY,
      connected: !!club.stripeAccountId,
      chargesEnabled: club.stripeChargesEnabled,
      feePaidByPlayer: club.feePaidByPlayer,
      feeCents: this.env.PLATFORM_FEE_CENTS,
    }
  }

  /** Lien d'onboarding Stripe : crée le compte Standard du club à la première demande. */
  async onboarding(clubId: string) {
    const club = await this.club(clubId)
    const stripe = this.client()
    const accountId =
      club.stripeAccountId ??
      (
        await this.prisma.club.update({
          where: { id: clubId },
          data: {
            stripeAccountId: (
              await stripe.accounts.create({
                type: 'standard',
                country: 'FR',
                business_profile: { name: club.name },
              })
            ).id,
          },
        })
      ).stripeAccountId
    const back = `${this.env.APP_URL}/club`
    const link = await stripe.accountLinks.create({
      account: accountId ?? '',
      type: 'account_onboarding',
      refresh_url: back,
      return_url: back,
    })
    return { url: link.url }
  }

  async setFeePolicy(clubId: string, feePaidByPlayer: boolean) {
    await this.prisma.club.update({ where: { id: clubId }, data: { feePaidByPlayer } })
    return this.status(clubId)
  }

  // ---------- Paiement d'une inscription ----------

  /** Session Checkout sur le compte du club pour la place tenue ; retour sur le lien de gestion. */
  async checkout(token: string) {
    const reg = await this.prisma.registration.findUnique({
      where: { manageToken: token },
      include: { event: { include: { tournament: { include: { club: true } } } }, payments: true },
    })
    if (!reg)
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Lien d’inscription inconnu' })
    const { event } = reg
    const club = event.tournament.club
    if (!isPayable(event, club) || !club.stripeAccountId)
      throw conflict('PAYMENTS_DISABLED', 'Cette épreuve ne se paie pas en ligne')
    if (reg.payments.some((p) => p.status === 'SUCCEEDED'))
      throw conflict('ALREADY_PAID', 'Inscription déjà payée')
    if (reg.status !== 'CONFIRMED' || !reg.offerExpiresAt)
      throw conflict('NOTHING_TO_PAY', 'Aucune place à payer pour cette inscription')
    const fee = this.env.PLATFORM_FEE_CENTS
    const name = `${event.tournament.name} · ${eventLabel(event)}`
    const back = `${this.env.APP_URL}/inscription/gerer/${token}`
    const session = await this.client().checkout.sessions.create(
      {
        mode: 'payment',
        customer_email: reg.contactEmail ?? undefined,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: 'eur',
              unit_amount: event.priceCents,
              product_data: { name: `Inscription ${name}` },
            },
          },
          ...(club.feePaidByPlayer && fee
            ? [
                {
                  quantity: 1,
                  price_data: {
                    currency: 'eur',
                    unit_amount: fee,
                    product_data: { name: 'Frais de service Padel JA' },
                  },
                },
              ]
            : []),
        ],
        payment_intent_data: {
          // Commission d'application : elle doit rester inférieure au montant payé
          application_fee_amount: Math.min(fee, amountDue(event, club, fee) - 1),
          metadata: { registrationId: reg.id },
        },
        metadata: { registrationId: reg.id },
        success_url: `${back}?paiement=ok`,
        cancel_url: back,
      },
      {
        stripeAccount: club.stripeAccountId,
        idempotencyKey: `checkout:${reg.id}:${Math.floor(Date.now() / 60_000)}`,
      },
    )
    return { url: session.url ?? back }
  }

  /** Point d'entrée des webhooks Connect : signature vérifiée sur le corps brut. */
  async webhook(raw: Buffer | undefined, signature: string | undefined) {
    const secret = this.env.STRIPE_WEBHOOK_SECRET
    if (!secret || !raw || !signature)
      throw conflict('WEBHOOK_REJECTED', 'Webhook Stripe non configuré ou non signé')
    let event: Stripe.Event
    try {
      event = this.client().webhooks.constructEvent(raw, signature, secret)
    } catch {
      throw conflict('WEBHOOK_REJECTED', 'Signature Stripe invalide')
    }
    await this.handle(event)
    return { received: true }
  }

  /** Traitement d'un événement Stripe ; rejouable sans effet de bord (clés uniques en base). */
  async handle(event: Stripe.Event) {
    switch (event.type) {
      case 'checkout.session.completed':
        if (event.data.object.payment_status === 'paid') await this.paid(event.data.object)
        return
      case 'payment_intent.payment_failed':
        return this.failed(event.data.object)
      case 'charge.dispute.created':
        return this.disputed(event.data.object)
      case 'account.updated':
        await this.prisma.club.updateMany({
          where: { stripeAccountId: event.data.object.id },
          data: { stripeChargesEnabled: event.data.object.charges_enabled ?? false },
        })
        return
      default:
        return
    }
  }

  private async paid(session: Stripe.Checkout.Session) {
    const registrationId = session.metadata?.registrationId
    if (!registrationId) return
    const reg = await this.prisma.registration.findUnique({
      where: { id: registrationId },
      include: {
        event: { include: { tournament: { include: { club: true } } } },
        team: { include: { members: { include: { player: true }, orderBy: { position: 'asc' } } } },
      },
    })
    if (!reg) return
    const intent = typeof session.payment_intent === 'string' ? session.payment_intent : null
    const fee = Math.min(this.env.PLATFORM_FEE_CENTS, (session.amount_total ?? 0) - 1)
    // Idempotence : la session ne crée qu'un paiement, quel que soit le nombre de rejeux
    const created = await this.prisma.payment
      .create({
        data: {
          registrationId,
          amountCents: session.amount_total ?? 0,
          feeCents: Math.max(0, fee),
          method: 'ONLINE',
          status: 'SUCCEEDED',
          stripeCheckoutSessionId: session.id,
          stripePaymentIntentId: intent,
        },
      })
      .catch((error: { code?: string }) => {
        if (error.code === 'P2002') return null
        throw error
      })
    if (!created) return
    const { tournamentId } = reg.event
    if (reg.status === 'CONFIRMED')
      await this.prisma.registration.update({
        where: { id: reg.id },
        data: { offerExpiresAt: null, balanceCents: 0 },
      })
    // Payée après la libération de sa place : à rembourser par le JAP (PJA-57)
    await this.registrations.log(
      tournamentId,
      null,
      reg.status === 'CONFIRMED' ? 'payment.succeeded' : 'payment.after_release',
      { registrationId: reg.id, amountCents: created.amountCents, paymentId: created.id },
    )
    if (reg.contactEmail)
      await this.mail
        .send(
          receiptMail(reg.contactEmail, {
            club: reg.event.tournament.club,
            tournament: reg.event.tournament.name,
            event: eventLabel(reg.event),
            players: reg.team.members.map((m) => `${m.player.firstName} ${m.player.lastName}`),
            amountCents: created.amountCents,
            feeCents: reg.event.tournament.club.feePaidByPlayer ? created.feeCents : 0,
            paidAt: created.createdAt,
          }),
        )
        .catch((error) => this.logger.error('Reçu non envoyé', error))
  }

  private async failed(intent: Stripe.PaymentIntent) {
    const registrationId = intent.metadata?.registrationId
    if (!registrationId) return
    const exists = await this.prisma.registration.findUnique({ where: { id: registrationId } })
    if (!exists) return
    await this.prisma.payment.upsert({
      where: { stripePaymentIntentId: intent.id },
      create: {
        registrationId,
        amountCents: intent.amount,
        method: 'ONLINE',
        status: 'FAILED',
        stripePaymentIntentId: intent.id,
      },
      update: {},
    })
  }

  private async disputed(dispute: Stripe.Dispute) {
    const intent = typeof dispute.payment_intent === 'string' ? dispute.payment_intent : null
    if (!intent) return
    const payment = await this.prisma.payment.findUnique({
      where: { stripePaymentIntentId: intent },
      include: { registration: { include: { event: true } } },
    })
    if (!payment || payment.status === 'DISPUTED') return
    await this.prisma.payment.update({ where: { id: payment.id }, data: { status: 'DISPUTED' } })
    await this.registrations.log(
      payment.registration.event.tournamentId,
      null,
      'payment.disputed',
      {
        registrationId: payment.registrationId,
        paymentId: payment.id,
        reason: dispute.reason,
      },
    )
  }

  private async club(id: string) {
    const club = await this.prisma.club.findUnique({ where: { id } })
    if (!club) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Club introuvable' })
    return club
  }
}
