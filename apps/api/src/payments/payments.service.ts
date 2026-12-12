import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common'
import { ON_SITE_METHODS, type PairPaymentState, printName } from '@padelja/shared'
import Stripe from 'stripe'
import { loadEnv } from '../config/env'
import type { Payment, PaymentMethod, PaymentStatus } from '../generated/prisma/client'
import { MailService } from '../mail/mail.service'
import { PrismaService } from '../prisma/prisma.service'
import { eventLabel } from '../public/registration.mails'
import { RegistrationsService } from '../registrations/registrations.service'
import { amountDue, creditedCents, isPayable } from './payable'
import { disputeMail, receiptMail, refundMail } from './payments.mails'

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
    if (this.stripe) return this.stripe
    if (!key) throw conflict('PAYMENTS_DISABLED', 'Le paiement en ligne n’est pas configuré')
    this.stripe = new Stripe(key)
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
      refundDeadlineDays: club.refundDeadlineDays,
      refundRetainedCents: club.refundRetainedCents,
      disputes: (
        await this.prisma.payment.findMany({
          where: { status: 'DISPUTED', registration: { event: { tournament: { clubId } } } },
          include: { registration: { include: { event: { include: { tournament: true } } } } },
          orderBy: { updatedAt: 'desc' },
        })
      ).map((p) => ({
        paymentId: p.id,
        tournament: p.registration.event.tournament.name,
        amountCents: p.amountCents,
        createdAt: p.updatedAt.toISOString(),
      })),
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

  async setPolicy(
    clubId: string,
    input: {
      feePaidByPlayer?: boolean
      refundDeadlineDays?: number | null
      refundRetainedCents?: number
    },
  ) {
    await this.prisma.club.update({ where: { id: clubId }, data: input })
    return this.status(clubId)
  }

  // ---------- Remboursements (PJA-57) ----------

  /**
   * Remboursement total ou partiel sur le compte du club. `refundFee` rend aussi la commission
   * Padel JA, au prorata (épreuve annulée, place jamais obtenue) ; sinon elle reste acquise.
   * ponytail: règle de commission à aligner sur les CGV clubs (PJA-59).
   */
  async refund(
    paymentId: string,
    input: { amountCents?: number; reason: string; refundFee?: boolean; manual?: boolean },
    userId: string | null,
  ) {
    const p = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        registration: {
          include: { event: { include: { tournament: { include: { club: true } } } } },
        },
      },
    })
    if (!p) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Paiement introuvable' })
    const left = p.amountCents - p.refundedCents
    const amount = Math.min(input.amountCents ?? left, left)
    if (!['SUCCEEDED', 'PARTIALLY_REFUNDED'].includes(p.status) || amount <= 0)
      throw conflict('NOTHING_TO_REFUND', 'Rien à rembourser sur ce paiement')
    const { event } = p.registration
    // Sur place : l'argent est rendu de la main à la main, on le note. Jamais d'office (désistement,
    // épreuve annulée) : seulement quand le JAP le déclare depuis la caisse.
    if (p.method !== 'ONLINE') {
      if (!input.manual || p.method === 'WAIVED')
        throw conflict('NOT_REFUNDABLE', 'Ce paiement ne se rembourse pas ici')
      const refunded = p.refundedCents + amount
      await this.prisma.payment.update({
        where: { id: p.id },
        data: { refundedCents: refunded, status: refundStatus(p.amountCents, refunded) },
      })
      await this.registrations.log(event.tournamentId, userId, 'payment.refunded_on_site', {
        paymentId: p.id,
        registrationId: p.registrationId,
        method: p.method,
        amountCents: amount,
        reason: input.reason,
      })
      return { refundedCents: refunded, status: refundStatus(p.amountCents, refunded) }
    }
    const club = event.tournament.club
    if (!club.stripeAccountId || !p.stripePaymentIntentId)
      throw conflict('PAYMENTS_DISABLED', 'Paiement non remboursable en ligne')
    await this.client().refunds.create(
      {
        payment_intent: p.stripePaymentIntentId,
        amount,
        refund_application_fee: input.refundFee ?? false,
        metadata: { paymentId: p.id },
      },
      {
        stripeAccount: club.stripeAccountId,
        idempotencyKey: `refund:${p.id}:${p.refundedCents}:${amount}`,
      },
    )
    const refunded = p.refundedCents + amount
    // Écriture conditionnelle : deux clics simultanés ne comptent qu'un remboursement
    const { count } = await this.prisma.payment.updateMany({
      where: { id: p.id, refundedCents: p.refundedCents },
      data: {
        refundedCents: refunded,
        status: refundStatus(p.amountCents, refunded),
      },
    })
    if (count) {
      await this.registrations.log(event.tournamentId, userId, 'payment.refunded', {
        paymentId: p.id,
        registrationId: p.registrationId,
        amountCents: amount,
        reason: input.reason,
      })
      if (p.registration.contactEmail)
        await this.mail
          .send(
            refundMail(p.registration.contactEmail, {
              club: club.name,
              tournament: event.tournament.name,
              event: eventLabel(event),
              amountCents: amount,
              reason: input.reason,
            }),
          )
          .catch((error) => this.logger.error('Reçu de remboursement non envoyé', error))
    }
    const saved = await this.prisma.payment.findUniqueOrThrow({ where: { id: p.id } })
    return { refundedCents: saved.refundedCents, status: saved.status }
  }

  /** Désistement par la paire dans le délai du club : remboursement automatique, retenue déduite. */
  async refundWithdrawal(registrationId: string) {
    const reg = await this.prisma.registration.findUnique({
      where: { id: registrationId },
      include: { payments: true, event: { include: { tournament: { include: { club: true } } } } },
    })
    const club = reg?.event.tournament.club
    if (!reg || !club || club.refundDeadlineDays === null) return
    const limit = new Date(
      reg.event.tournament.startsOn.getTime() - club.refundDeadlineDays * 86_400_000,
    )
    if (new Date() > limit) return
    for (const p of reg.payments.filter((x) => x.status === 'SUCCEEDED')) {
      const amount = p.amountCents - p.refundedCents - club.refundRetainedCents
      if (amount > 0)
        await this.refund(
          p.id,
          { amountCents: amount, reason: 'Désistement dans le délai du club' },
          null,
        ).catch((error) => this.logger.error('Remboursement automatique en échec', error))
    }
  }

  /** Annulation d'une épreuve : toutes les paires retirées, remboursées en totalité et prévenues. */
  async cancelEvent(tournamentId: string, eventId: string, userId: string) {
    const regs = await this.prisma.registration.findMany({
      where: { eventId, event: { tournamentId }, status: { not: 'WITHDRAWN' } },
      include: { payments: true },
    })
    await this.prisma.registration.updateMany({
      where: { id: { in: regs.map((r) => r.id) } },
      data: { status: 'WITHDRAWN', offerExpiresAt: null, waitlistRank: null, wildcardNumber: null },
    })
    let refunded = 0
    for (const p of regs.flatMap((r) => r.payments))
      if (['SUCCEEDED', 'PARTIALLY_REFUNDED'].includes(p.status)) {
        // Un remboursement en échec n'arrête pas les autres ; le JAP le relance depuis la fiche paire
        await this.refund(p.id, { reason: 'Épreuve annulée', refundFee: true }, userId).then(
          () => refunded++,
          (error) => this.logger.error('Remboursement en échec', error),
        )
      }
    await this.registrations.log(tournamentId, userId, 'event.cancelled', {
      eventId,
      withdrawn: regs.length,
      refunded,
    })
    return { withdrawn: regs.length, refunded }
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
      case 'charge.dispute.closed':
        return this.disputeClosed(event.data.object)
      case 'charge.refunded':
        // Remboursement fait depuis le tableau de bord Stripe du club : la caisse le reprend
        return this.chargeRefunded(event.data.object)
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
    if (reg.status !== 'CONFIRMED')
      // Payée après la libération de sa place : remboursée d'office, commission comprise
      await this.refund(
        created.id,
        { reason: 'Place libérée avant le paiement', refundFee: true },
        null,
      ).catch((error) => this.logger.error('Remboursement automatique en échec', error))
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
    const { tournament } = await this.prisma.event.findUniqueOrThrow({
      where: { id: payment.registration.eventId },
      include: { tournament: true },
    })
    await this.registrations.log(tournament.id, null, 'payment.disputed', {
      registrationId: payment.registrationId,
      paymentId: payment.id,
      reason: dispute.reason,
    })
    const admins = await this.prisma.membership.findMany({
      where: { clubId: tournament.clubId, role: 'ADMIN' },
      select: { user: { select: { email: true } } },
    })
    if (admins.length)
      await this.mail
        .send(
          disputeMail(
            admins.map((a) => a.user.email),
            {
              tournament: tournament.name,
              amountCents: payment.amountCents,
              reason: dispute.reason,
            },
          ),
        )
        .catch((error) => this.logger.error('Alerte litige non envoyée', error))
  }

  private async disputeClosed(dispute: Stripe.Dispute) {
    const intent = typeof dispute.payment_intent === 'string' ? dispute.payment_intent : null
    const p = intent && (await this.byIntent(intent))
    if (!p) return
    const status =
      dispute.status === 'lost' ? 'DISPUTE_LOST' : refundStatus(p.amountCents, p.refundedCents)
    await this.setStripeState(p, { status }, `payment.dispute_${dispute.status}`)
  }

  private async chargeRefunded(charge: Stripe.Charge) {
    const intent = typeof charge.payment_intent === 'string' ? charge.payment_intent : null
    const p = intent && (await this.byIntent(intent))
    // Déjà compté (remboursement lancé depuis Padel JA) : rien à faire
    if (!p || charge.amount_refunded <= p.refundedCents) return
    await this.setStripeState(
      p,
      {
        refundedCents: charge.amount_refunded,
        status:
          p.status === 'DISPUTED' || p.status === 'DISPUTE_LOST'
            ? p.status
            : refundStatus(p.amountCents, charge.amount_refunded),
      },
      'payment.refunded_in_stripe',
    )
  }

  private byIntent(intent: string) {
    return this.prisma.payment.findUnique({
      where: { stripePaymentIntentId: intent },
      include: { registration: { include: { event: true } } },
    })
  }

  /** Aligne un paiement en ligne sur Stripe et le note au journal s'il a changé. */
  private async setStripeState(
    p: Payment & { registration: { id: string; event: { tournamentId: string } } },
    data: { status: PaymentStatus; refundedCents?: number },
    action: string,
  ) {
    const refundedCents = data.refundedCents ?? p.refundedCents
    if (data.status === p.status && refundedCents === p.refundedCents) return false
    await this.prisma.payment.update({ where: { id: p.id }, data: { ...data, refundedCents } })
    await this.registrations.log(p.registration.event.tournamentId, null, action, {
      paymentId: p.id,
      registrationId: p.registration.id,
      from: p.status,
      to: data.status,
      refundedCents,
    })
    return true
  }

  /**
   * Relit un paiement en ligne sur Stripe (remboursements et litiges faits hors de Padel JA, webhook
   * manqué). Stripe fait foi : un paiement en ligne ne change jamais d'état à la main.
   */
  async syncFromStripe(tournamentId: string, paymentId: string) {
    const p = await this.prisma.payment.findFirst({
      where: { id: paymentId, registration: { event: { tournamentId } } },
      include: {
        registration: {
          include: { event: { include: { tournament: { include: { club: true } } } } },
        },
      },
    })
    if (!p) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Paiement introuvable' })
    const account = p.registration.event.tournament.club.stripeAccountId
    if (p.method !== 'ONLINE' || !p.stripePaymentIntentId || !account)
      throw conflict('NOT_STRIPE', 'Ce paiement n’est pas tenu par Stripe')
    const stripe = this.client()
    const intent = await stripe.paymentIntents.retrieve(
      p.stripePaymentIntentId,
      { expand: ['latest_charge'] },
      { stripeAccount: account },
    )
    const charge = typeof intent.latest_charge === 'object' ? intent.latest_charge : null
    const dispute = charge?.disputed
      ? (
          await stripe.disputes.list(
            { payment_intent: intent.id, limit: 1 },
            { stripeAccount: account },
          )
        ).data[0]
      : undefined
    const refunded = charge?.amount_refunded ?? 0
    const status: PaymentStatus =
      intent.status !== 'succeeded'
        ? 'FAILED'
        : dispute?.status === 'lost'
          ? 'DISPUTE_LOST'
          : dispute && dispute.status !== 'won' && dispute.status !== 'warning_closed'
            ? 'DISPUTED'
            : refundStatus(p.amountCents, refunded)
    await this.setStripeState(p, { status, refundedCents: refunded }, 'payment.synced')
    return { refundedCents: refunded, status }
  }

  // ---------- Encaissements sur place (PJA-58) ----------

  /** Encaissement au pointage, en un geste : par défaut tout le reste dû. Rejeu hors ligne sans doublon. */
  async recordOnSite(
    tournamentId: string,
    userId: string,
    input: {
      teamId: string
      method: PaymentMethod
      amountCents?: number
      clientRef: string
      note?: string
    },
  ) {
    if (await this.prisma.payment.count({ where: { clientRef: input.clientRef } })) return
    const reg = await this.prisma.registration.findFirst({
      where: { teamId: input.teamId, event: { tournamentId }, status: { not: 'WITHDRAWN' } },
      include: { event: true, payments: true },
    })
    if (!reg) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Paire introuvable' })
    const left =
      reg.event.priceCents -
      reg.payments.reduce((sum, p) => sum + creditedCents(p, reg.event.priceCents), 0)
    // Jamais au-delà du reste dû : une double saisie ne crée pas de trop-perçu
    const amount = Math.min(input.amountCents ?? left, left)
    if (amount <= 0) throw conflict('NOTHING_DUE', 'Cette paire ne doit plus rien')
    const created = await this.prisma.payment
      .create({
        data: {
          registrationId: reg.id,
          amountCents: amount,
          method: input.method,
          status: 'SUCCEEDED',
          recordedById: userId,
          clientRef: input.clientRef,
          note: input.note || null,
        },
      })
      .catch((error: unknown) => {
        // Deux rejeus simultanés : le second ne crée rien
        if ((error as { code?: string }).code === 'P2002') return null
        throw error
      })
    if (created)
      await this.registrations.log(tournamentId, userId, 'payment.on_site', {
        registrationId: reg.id,
        paymentId: created.id,
        method: input.method,
        amountCents: amount,
      })
  }

  /** Annulation d'une saisie sur place : elle ne compte plus mais reste visible et au journal. */
  async cancelOnSite(tournamentId: string, paymentId: string, userId: string) {
    await this.updateManual(tournamentId, paymentId, { status: 'CANCELLED' }, userId)
  }

  /**
   * Correction d'un encaissement saisi à la main : mode, montant, part rendue, annulation ou
   * rétablissement. Un paiement en ligne est refusé : Stripe le tient (remboursement par Stripe).
   */
  async updateManual(
    tournamentId: string,
    paymentId: string,
    input: {
      method?: PaymentMethod
      amountCents?: number
      refundedCents?: number
      status?: 'SUCCEEDED' | 'CANCELLED'
      note?: string | null
    },
    userId: string,
  ) {
    const p = await this.prisma.payment.findFirst({
      where: { id: paymentId, registration: { event: { tournamentId } } },
    })
    if (!p) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Encaissement introuvable' })
    if (p.method === 'ONLINE')
      throw conflict(
        'STRIPE_MANAGED',
        'Un paiement en ligne se rembourse par Stripe, il ne se corrige pas à la main',
      )
    const method = input.method ?? p.method
    const amountCents = input.amountCents ?? p.amountCents
    const refundedCents = method === 'WAIVED' ? 0 : (input.refundedCents ?? p.refundedCents)
    if (refundedCents > amountCents)
      throw conflict('REFUND_TOO_HIGH', 'On ne peut pas rendre plus que le montant encaissé')
    const cancelled =
      input.status === 'CANCELLED' || (p.status === 'CANCELLED' && input.status !== 'SUCCEEDED')
    const status = cancelled ? 'CANCELLED' : refundStatus(amountCents, refundedCents)
    const note = input.note === undefined ? p.note : input.note || null
    await this.prisma.payment.update({
      where: { id: p.id },
      data: { method, amountCents, refundedCents, status, note },
    })
    await this.registrations.log(tournamentId, userId, 'payment.updated', {
      paymentId: p.id,
      registrationId: p.registrationId,
      from: {
        method: p.method,
        amountCents: p.amountCents,
        refundedCents: p.refundedCents,
        status: p.status,
      },
      to: { method, amountCents, refundedCents, status },
    })
  }

  /** Récapitulatif financier du tournoi : solde et état par paire, total par mode, pour le trésorier. */
  async summary(tournamentId: string) {
    const regs = await this.prisma.registration.findMany({
      where: { event: { tournamentId, priceCents: { gt: 0 } } },
      include: {
        event: true,
        payments: { orderBy: { createdAt: 'asc' } },
        team: { include: { members: { include: { player: true }, orderBy: { position: 'asc' } } } },
      },
      orderBy: { createdAt: 'asc' },
    })
    const totals: Record<string, number> = {
      ONLINE: 0,
      CASH: 0,
      CARD_ON_SITE: 0,
      CHECK: 0,
      TRANSFER: 0,
      WAIVED: 0,
    }
    const pairs = regs
      // Paire retirée sans paiement à suivre : hors du récapitulatif
      .filter(
        (r) =>
          r.status !== 'WITHDRAWN' ||
          r.payments.some((p) => creditedCents(p, 1) > 0 || p.refundedCents > 0),
      )
      .map((r) => {
        const price = r.event.priceCents
        const rows = r.payments.map((p) => ({ p, cents: creditedCents(p, price) }))
        for (const { p, cents } of rows) totals[p.method] = (totals[p.method] ?? 0) + cents
        const sum = (keep: (m: string) => boolean) =>
          rows.filter((x) => keep(x.p.method)).reduce((s, x) => s + x.cents, 0)
        const onlineCents = sum((m) => m === 'ONLINE')
        const waivedCents = sum((m) => m === 'WAIVED')
        const onSiteCents = sum((m) => m !== 'ONLINE' && m !== 'WAIVED')
        const withdrawn = r.status === 'WITHDRAWN'
        const dueCents = withdrawn ? 0 : price
        const credited = onlineCents + onSiteCents + waivedCents
        const refundedCents = r.payments.reduce((s, p) => s + p.refundedCents, 0)
        const remainingCents = Math.max(0, dueCents - credited)
        const has = (status: string) => r.payments.some((p) => p.status === status)
        const state: PairPaymentState = has('DISPUTED')
          ? 'litige'
          : credited - waivedCents > dueCents
            ? 'trop_percu'
            : remainingCents === 0 && dueCents > 0
              ? onlineCents + onSiteCents === 0
                ? 'offert'
                : 'paye'
              : credited > 0
                ? 'partiel'
                : has('DISPUTE_LOST') && !withdrawn
                  ? 'du'
                  : refundedCents > 0 || withdrawn
                    ? 'rembourse'
                    : has('FAILED')
                      ? 'echec'
                      : 'du'
        return {
          registrationId: r.id,
          teamId: r.teamId,
          team: r.team.members.map((m) => printName(m.player, false)).join(' / '),
          event: eventLabel(r.event),
          withdrawn,
          state,
          dueCents,
          onlineCents,
          onSiteCents,
          waivedCents,
          remainingCents,
          refundedCents,
          payments: rows.map(({ p, cents }) => ({
            id: p.id,
            method: p.method,
            status: p.status,
            amountCents: cents,
            grossCents: p.amountCents,
            refundedCents: p.refundedCents,
            stripe: p.method === 'ONLINE',
            note: p.note,
            at: p.createdAt.toISOString(),
          })),
        }
      })
    totals.onSite = ON_SITE_METHODS.reduce((sum, m) => sum + (totals[m] ?? 0), 0)
    totals.remaining = pairs.reduce((s, x) => s + x.remainingCents, 0)
    totals.refunded = pairs.reduce((s, x) => s + x.refundedCents, 0)
    totals.disputes = regs.reduce(
      (s, r) => s + r.payments.filter((p) => p.status === 'DISPUTED').length,
      0,
    )
    totals.overpaid = pairs.reduce(
      (s, x) => s + Math.max(0, x.onlineCents + x.onSiteCents - x.dueCents),
      0,
    )
    return { pairs, totals }
  }

  async assertInTournament(paymentId: string, tournamentId: string) {
    const ok = await this.prisma.payment.count({
      where: { id: paymentId, registration: { event: { tournamentId } } },
    })
    if (!ok) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Paiement introuvable' })
  }

  private async club(id: string) {
    const club = await this.prisma.club.findUnique({ where: { id } })
    if (!club) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Club introuvable' })
    return club
  }
}

/** État d'un paiement encaissé selon la part déjà rendue. */
function refundStatus(amountCents: number, refundedCents: number): PaymentStatus {
  if (refundedCents <= 0) return 'SUCCEEDED'
  return refundedCents >= amountCents ? 'REFUNDED' : 'PARTIALLY_REFUNDED'
}
