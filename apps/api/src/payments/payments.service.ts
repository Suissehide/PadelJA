import { createHash } from 'node:crypto'
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common'
import {
  ON_SITE_METHODS,
  type PairPaymentState,
  pickLocale,
  printName,
  translate,
  translateLabel,
} from '@padelja/shared'
import Stripe from 'stripe'
import { loadEnv } from '../config/env'
import type { Payment, PaymentMethod, PaymentStatus, Prisma } from '../generated/prisma/client'
import { JobsService } from '../jobs/jobs.service'
import { MailService } from '../mail/mail.service'
import { PrismaService } from '../prisma/prisma.service'
import { eventLabel } from '../public/registration.mails'
import { REFUND_JOB, RegistrationsService } from '../registrations/registrations.service'
import { credited, shareBalances } from '../registrations/shares'
import { SharesService } from '../registrations/shares.service'
import { isPayable } from './payable'
import { disputeMail, REFUND_REASONS, receiptMail, refundMail } from './payments.mails'

const MASS_REFUND_JOB = 'payments.refund-marked'
/** Paiements encaissés dont il reste quelque chose à rendre. */
export const REFUNDABLE = ['SUCCEEDED', 'PARTIALLY_REFUNDED'] as const satisfies PaymentStatus[]
const conflict = (code: string, message: string) => new ConflictException({ code, message })

/**
 * Stripe Connect (PJA-56) : le club est le marchand (compte Standard, charges directes), Padel JA
 * prélève sa commission d'application. Le paiement se fait sur Stripe Checkout (CB, Apple Pay,
 * Google Pay) ; les webhooks signés valident l'inscription, de façon idempotente.
 */
@Injectable()
export class PaymentsService implements OnModuleInit {
  private readonly logger = new Logger('Paiements')
  private readonly env = loadEnv()
  private stripe?: Stripe

  constructor(
    private readonly prisma: PrismaService,
    private readonly registrations: RegistrationsService,
    private readonly mail: MailService,
    private readonly shares: SharesService,
    private readonly jobs: JobsService,
  ) {}

  async onModuleInit() {
    await this.jobs.handle<{ tournamentId: string; userId: string | null }>(
      MASS_REFUND_JOB,
      async ({ tournamentId, userId }) => {
        const left = await this.refundMarked(tournamentId, userId)
        // Erreur levée : pg-boss réessaie, puis le JAP relance depuis la fiche du tournoi
        if (left) throw new Error(`${left} remboursement(s) refusé(s)`)
      },
    )
    // Inscription retirée (délai de paiement passé) alors qu'une part était réglée : remboursée
    await this.jobs.handle<{ registrationId: string }>(REFUND_JOB, async ({ registrationId }) => {
      const reg = await this.prisma.registration.findUnique({
        where: { id: registrationId },
        include: { payments: true },
      })
      for (const p of reg?.payments ?? [])
        if (p.method === 'ONLINE' && ['SUCCEEDED', 'PARTIALLY_REFUNDED'].includes(p.status))
          await this.refund(p.id, { reason: REFUND_REASONS.unpaid, refundFee: true }, null).catch(
            (error) => this.logger.error('Remboursement automatique en échec', error),
          )
    })
  }

  private client() {
    const key = this.env.STRIPE_SECRET_KEY
    if (this.stripe) return this.stripe
    if (!key) throw conflict('PAYMENTS_DISABLED', 'Le paiement en ligne n’est pas configuré')
    this.stripe = new Stripe(key)
    return this.stripe
  }

  /**
   * Encaisser demande la clé et le secret du webhook : sans lui, un joueur paierait sans que sa
   * place soit confirmée. Rembourser et relire Stripe ne demandent que la clé.
   */
  private get enabled() {
    return !!this.env.STRIPE_SECRET_KEY && !!this.env.STRIPE_WEBHOOK_SECRET
  }

  /** Stripe refuse ou ne répond pas : noté, et une erreur lisible plutôt qu'une erreur 500. */
  private readonly unavailable = (error: unknown): never => {
    this.logger.error('Stripe a refusé la demande', error)
    throw conflict(
      'PAYMENT_UNAVAILABLE',
      'Le paiement en ligne ne répond pas pour le moment : réessaie dans quelques minutes',
    )
  }

  // ---------- Espace club ----------

  async status(clubId: string) {
    let club = await this.club(clubId)
    if (club.stripeAccountId && this.env.STRIPE_SECRET_KEY) {
      // Compte détaché ou inconnu de cette clé : plus d'encaissement. Panne Stripe : dernier état connu
      const chargesEnabled = await this.client()
        .accounts.retrieve(club.stripeAccountId)
        .then(
          (account) => account.charges_enabled,
          (error) => {
            this.logger.warn(`Compte Stripe illisible pour ${clubId} : ${(error as Error).message}`)
            return isAccountGone(error) ? false : club.stripeChargesEnabled
          },
        )
      if (chargesEnabled !== club.stripeChargesEnabled)
        club = await this.prisma.club.update({
          where: { id: clubId },
          data: { stripeChargesEnabled: chargesEnabled },
        })
    }
    return {
      available: this.enabled,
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

  /**
   * Lien d'onboarding Stripe : crée le compte du club à la première demande. Accounts v2 (Stripe
   * refuse POST /v1/accounts aux nouvelles intégrations Connect) : configuration « merchant »
   * pour les paiements directs, Dashboard Stripe complet (comme un compte Standard), frais et
   * pertes à la charge de Stripe. Le compte reste lisible en v1 (accounts.retrieve, account.updated).
   * Le club saisit son nom et son identité dans l'onboarding Stripe.
   */
  async onboarding(clubId: string) {
    const club = await this.club(clubId)
    if (!this.enabled)
      throw conflict('PAYMENTS_DISABLED', 'Le paiement en ligne n’est pas configuré')
    if (club.stripeAccountId)
      try {
        return await this.onboardingLink(club.stripeAccountId)
      } catch (error) {
        // Compte détaché, ou créé avec une autre clé (test puis réel) : le club repart sur un neuf
        if (!isAccountGone(error)) return this.unavailable(error)
      }
    return this.createAccount(clubId)
      .then((id) => this.onboardingLink(id))
      .catch(this.unavailable)
  }

  private async createAccount(clubId: string) {
    // Plateforme française : le nom et l'identité ne passent que par l'onboarding Stripe (ou des
    // « account tokens »), pas par l'API
    const { id } = await this.client().v2.core.accounts.create({
      dashboard: 'full',
      identity: { country: 'FR' },
      configuration: {
        merchant: { capabilities: { card_payments: { requested: true } } },
      },
      defaults: {
        currency: 'eur',
        locales: ['fr-FR'],
        responsibilities: { fees_collector: 'stripe', losses_collector: 'stripe' },
      },
    })
    await this.prisma.club.update({
      where: { id: clubId },
      data: { stripeAccountId: id, stripeChargesEnabled: false },
    })
    return id
  }

  private async onboardingLink(account: string) {
    const back = `${this.env.APP_URL}/club`
    const link = await this.client().v2.core.accountLinks.create({
      account,
      use_case: {
        type: 'account_onboarding',
        account_onboarding: { refresh_url: back, return_url: back },
      },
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
        share: { select: { email: true } },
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
        // Stripe rejoue la même réponse pour la même clé : après un refus, il en faut une neuve. Pas
        // de double remboursement possible, Stripe refuse de rendre plus que le montant payé.
        idempotencyKey: `refund:${p.id}:${p.refundedCents}:${amount}${p.refundError && amount === left ? `:${Math.floor(Date.now() / 60_000)}` : ''}`,
      },
    )
    const refunded = p.refundedCents + amount
    // Écriture conditionnelle : deux clics simultanés ne comptent qu'un remboursement
    const { count } = await this.prisma.payment.updateMany({
      where: { id: p.id, refundedCents: p.refundedCents },
      data: {
        refundedCents: refunded,
        status: refundStatus(p.amountCents, refunded),
        refundError: null,
      },
    })
    if (count) {
      await this.registrations.log(event.tournamentId, userId, 'payment.refunded', {
        paymentId: p.id,
        registrationId: p.registrationId,
        amountCents: amount,
        reason: input.reason,
      })
      // Le reçu va au joueur qui a payé sa part, à défaut au contact de la paire
      const to = p.share?.email ?? p.registration.contactEmail
      if (to)
        await this.mail
          .send(
            refundMail(
              to,
              {
                club: club.name,
                tournament: event.tournament.name,
                event: eventLabel(event),
                amountCents: amount,
                reason: input.reason,
              },
              pickLocale(p.registration.locale),
            ),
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
    // Retenue par paire : partagée entre les paiements quand chaque joueur a réglé sa part
    const online = reg.payments
      .filter((x) => x.method === 'ONLINE' && x.status === 'SUCCEEDED')
      .sort((a, b) => a.amountCents - b.amountCents)
    let retained = club.refundRetainedCents
    for (const [i, p] of online.entries()) {
      const kept = Math.min(p.amountCents, Math.ceil(retained / (online.length - i)))
      retained -= kept
      const amount = p.amountCents - p.refundedCents - kept
      if (amount > 0)
        await this.refund(
          p.id,
          { amountCents: amount, reason: REFUND_REASONS.withdrawal },
          null,
        ).catch((error) => this.logger.error('Remboursement automatique en échec', error))
    }
  }

  // ---------- Remboursement en masse (annulation, report ; PJA-125) ----------

  /**
   * Marque les paiements en ligne de ces inscriptions « à rembourser en totalité » ; à appeler dans la
   * transaction qui les désiste, pour qu'aucun ne se perde. `startRefunds` lance ensuite la tâche.
   * Le sur place n'est jamais rendu d'office : la caisse le signale au JAP.
   */
  async markForRefund(tx: Prisma.TransactionClient, registrationIds: string[], reason: string) {
    const { count } = await tx.payment.updateMany({
      where: {
        registrationId: { in: registrationIds },
        method: 'ONLINE',
        status: { in: [...REFUNDABLE] },
      },
      data: { refundDueAt: new Date(), refundReason: reason, refundError: null },
    })
    return count
  }

  async startRefunds(tournamentId: string, userId: string | null) {
    await this.jobs.send(MASS_REFUND_JOB, { tournamentId, userId })
  }

  /**
   * Rembourse tout ce qui est marqué, commission comprise (l'organisateur annule ou reporte : voir les
   * CGU). Rejouable : seuls les paiements encore dus repartent. Un refus est gardé sur le paiement et
   * n'arrête pas les autres. Renvoie ce qui reste dû.
   */
  async refundMarked(tournamentId: string, userId: string | null) {
    const due = { refundDueAt: { not: null }, status: { in: [...REFUNDABLE] } }
    const list = await this.prisma.payment.findMany({
      where: { ...due, registration: { event: { tournamentId } } },
      orderBy: { createdAt: 'asc' },
      select: { id: true, refundReason: true },
    })
    let left = 0
    for (const p of list)
      try {
        await this.refund(
          p.id,
          { reason: p.refundReason ?? REFUND_REASONS.cancelled, refundFee: true },
          userId,
        )
      } catch (error) {
        // Réponse perdue ou remboursé depuis Stripe : Stripe fait foi avant de parler d'échec
        await this.syncFromStripe(tournamentId, p.id).catch(() => undefined)
        const { count } = await this.prisma.payment.updateMany({
          where: { id: p.id, ...due },
          data: {
            refundError: (error instanceof Error ? error.message : String(error)).slice(0, 300),
          },
        })
        left += count
      }
    return left
  }

  // ---------- Paiement d'une inscription ----------

  /**
   * Session Checkout sur le compte du club pour la place tenue : les parts choisies (par défaut
   * toutes celles qui restent), frais de service Padel JA par joueur. Retour sur le lien d'origine.
   */
  async checkout(
    token: string,
    opts: { shareIds?: string[]; back?: string; registrationId?: string } = {},
  ) {
    const reg = await this.prisma.registration.findUnique({
      where: opts.registrationId ? { id: opts.registrationId } : { manageToken: token },
      include: { event: { include: { tournament: { include: { club: true } } } } },
    })
    if (!reg)
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Lien d’inscription inconnu' })
    const { event } = reg
    const club = event.tournament.club
    if (!this.enabled || !isPayable(event, club) || !club.stripeAccountId)
      throw conflict('PAYMENTS_DISABLED', 'Cette épreuve ne se paie pas en ligne')
    if (reg.status !== 'CONFIRMED' || !reg.offerExpiresAt)
      throw conflict('NOTHING_TO_PAY', 'Aucune place à payer pour cette inscription')
    const balances = await this.shares.balances(reg.id)
    const chosen = balances.filter(
      (x) => x.remainingCents > 0 && (!opts.shareIds || opts.shareIds.includes(x.id)),
    )
    if (!chosen.length) throw conflict('ALREADY_PAID', 'Déjà réglé')
    const fee = club.feePaidByPlayer ? this.env.PLATFORM_FEE_CENTS : 0
    const commission = this.env.PLATFORM_FEE_CENTS * chosen.length
    const total = chosen.reduce((n, x) => n + x.remainingCents + fee, 0)
    const locale = pickLocale(reg.locale)
    const name = `${event.tournament.name} · ${translateLabel(locale, eventLabel(event))}`
    const back = opts.back ?? `${this.env.APP_URL}/inscription/gerer/${token}`
    // Une seule part : le paiement lui est rattaché ; plusieurs : il vaut pour la paire
    const shareId = chosen.length === 1 ? (chosen[0]?.id ?? '') : ''
    const metadata = {
      registrationId: reg.id,
      shareId,
      fee: String(commission),
      // Parts réglées par cette session, avec leur montant : repère une part payée deux fois
      shares: chosen.map((x) => `${x.id}:${x.remainingCents}`).join(','),
    }
    const params: Stripe.Checkout.SessionCreateParams = {
      mode: 'payment',
      // CB, Apple Pay et Google Pay : confirmés tout de suite. Un prélèvement SEPA mettrait des
      // jours, la place serait rendue avant
      allowed_payment_method_types: ['card'],
      locale,
      customer_email: chosen[0]?.email ?? reg.contactEmail ?? undefined,
      line_items: [
        ...chosen.map((x) => ({
          quantity: 1,
          price_data: {
            currency: 'eur',
            unit_amount: x.remainingCents,
            product_data: {
              name: `${translate(locale, 'checkout.entry', { name })} · ${x.player.firstName} ${x.player.lastName}${x.rate ? ` (${x.rate.label})` : ''}`,
            },
          },
        })),
        ...(fee
          ? [
              {
                quantity: chosen.length,
                price_data: {
                  currency: 'eur',
                  unit_amount: fee,
                  product_data: { name: translate(locale, 'checkout.fee') },
                },
              },
            ]
          : []),
      ],
      payment_intent_data: {
        // Commission d'application : elle doit rester inférieure au montant payé
        application_fee_amount: Math.max(0, Math.min(commission, total - 1)),
        metadata,
      },
      metadata,
      // Stripe remplace {CHECKOUT_SESSION_ID} : la page de retour fait valider le paiement
      success_url: `${back}?paiement=ok&session={CHECKOUT_SESSION_ID}`,
      cancel_url: back,
    }
    // Double clic : même demande, même session. Stripe refuse une clé reprise avec un autre contenu
    // (lien de gestion puis lien d'un joueur) : le contenu fait partie de la clé
    const digest = createHash('sha256').update(JSON.stringify(params)).digest('hex').slice(0, 24)
    const session = await this.client()
      .checkout.sessions.create(params, {
        stripeAccount: club.stripeAccountId,
        idempotencyKey: `checkout:${reg.id}:${digest}:${Math.floor(Date.now() / 60_000)}`,
      })
      .catch(this.unavailable)
    return { url: session.url ?? back }
  }

  /**
   * Retour de Stripe Checkout : la session est relue chez Stripe et validée sans attendre le webhook
   * (en retard ou manqué). Même traitement que le webhook, sans doublon. `token` : lien de gestion
   * ou lien de paiement d'un joueur.
   */
  async confirmSession(token: string, sessionId: string) {
    const reg = await this.prisma.registration.findFirst({
      where: { OR: [{ manageToken: token }, { shares: { some: { payToken: token } } }] },
      include: { event: { include: { tournament: { include: { club: true } } } } },
    })
    const account = reg?.event.tournament.club.stripeAccountId
    if (!reg || !account)
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Lien d’inscription inconnu' })
    const session = await this.client()
      .checkout.sessions.retrieve(sessionId, {}, { stripeAccount: account })
      .catch(this.unavailable)
    if (session.metadata?.registrationId === reg.id && session.payment_status === 'paid')
      await this.paid(session, account)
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
    // Un webhook Connect de production reçoit aussi les événements de test des clubs : un paiement
    // de test ne doit jamais confirmer une vraie place
    if (event.livemode !== /^(sk|rk)_live_/.test(this.env.STRIPE_SECRET_KEY ?? ''))
      return { received: true }
    await this.handle(event)
    return { received: true }
  }

  /** Traitement d'un événement Stripe ; rejouable sans effet de bord (clés uniques en base). */
  async handle(event: Stripe.Event) {
    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded':
        if (event.data.object.payment_status === 'paid')
          await this.paid(event.data.object, event.account)
        return
      case 'payment_intent.payment_failed':
        return this.failed(event.data.object, event.account)
      case 'charge.dispute.created':
        return this.disputed(event.data.object)
      case 'charge.dispute.closed':
        return this.disputeClosed(event.data.object)
      case 'charge.refunded':
        // Remboursement fait depuis le tableau de bord Stripe du club : la caisse le reprend
        return this.chargeRefunded(event.data.object)
      case 'refund.failed':
        return this.refundFailed(event.data.object)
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

  /** `account` : compte Stripe d'où vient le paiement, qui doit être celui du club organisateur. */
  private async paid(session: Stripe.Checkout.Session, account?: string) {
    const registrationId = session.metadata?.registrationId
    if (!registrationId) return
    const reg = await this.prisma.registration.findUnique({
      where: { id: registrationId },
      include: {
        event: { include: { tournament: { include: { club: true } } } },
        team: { include: { members: { include: { player: true }, orderBy: { position: 'asc' } } } },
      },
    })
    if (!reg || !this.fromClub(reg.event.tournament.club, account)) return
    const intent = typeof session.payment_intent === 'string' ? session.payment_intent : null
    // Commission : 1 € par joueur payé dans la session (anciennes sessions : 1 € par paire)
    const commission = Number(session.metadata?.fee ?? this.env.PLATFORM_FEE_CENTS)
    const fee = Math.min(commission, (session.amount_total ?? 0) - 1)
    // Idempotence : la session ne crée qu'un paiement, quel que soit le nombre de rejeux
    const data = {
      registrationId,
      amountCents: session.amount_total ?? 0,
      feeCents: Math.max(0, fee),
      method: 'ONLINE' as const,
      status: 'SUCCEEDED' as const,
      stripeCheckoutSessionId: session.id,
      stripePaymentIntentId: intent,
      shareId: session.metadata?.shareId || null,
    }
    const created = await this.prisma.payment
      .create({ data })
      .catch(async (error: { code?: string }) => {
        if (error.code !== 'P2002') throw error
        if (!intent) return null
        // Carte refusée puis acceptée dans la même session : même PaymentIntent, l'échec noté devient
        // le paiement réussi. Écriture conditionnelle : un rejeu ne trouve plus d'échec à reprendre
        const { count } = await this.prisma.payment.updateMany({
          where: { stripePaymentIntentId: intent, status: 'FAILED' },
          data: { ...data, createdAt: new Date() },
        })
        return count
          ? this.prisma.payment.findUnique({ where: { stripePaymentIntentId: intent } })
          : null
      })
    if (!created) {
      // Rejeu : rien à compter, mais un premier passage interrompu a pu laisser la place en attente
      if (reg.status === 'CONFIRMED' && reg.offerExpiresAt && (await this.shares.fullyPaid(reg.id)))
        await this.confirmSpot(reg.id)
      return
    }
    // Relu après l'écriture : une annulation du tournoi a pu désister la paire entre-temps
    const { status } = await this.prisma.registration.findUniqueOrThrow({
      where: { id: reg.id },
      select: { status: true },
    })
    if (status === 'CONFIRMED') await this.refundDuplicates(created, session.metadata?.shares)
    const { tournamentId } = reg.event
    if (status !== 'CONFIRMED')
      // Payée après la libération de sa place : remboursée d'office, commission comprise
      await this.refund(created.id, { reason: REFUND_REASONS.late, refundFee: true }, null).catch(
        async (error) => {
          this.logger.error('Remboursement automatique en échec', error)
          // Gardé « à rembourser » : relancé avec ceux de l'annulation (PJA-125)
          await this.markForRefund(this.prisma, [reg.id], REFUND_REASONS.late)
          await this.startRefunds(tournamentId, null)
        },
      )
    // La place est confirmée quand toutes les parts sont réglées ; sinon on prévient le partenaire
    const complete = await this.shares.fullyPaid(reg.id)
    if (status === 'CONFIRMED' && complete) await this.confirmSpot(reg.id)
    if (status === 'CONFIRMED' && !complete)
      await this.shares.notify(reg.id, 'PARTNER_PAID', (x) => x.remainingCents > 0)
    // Payée après la libération de sa place : à rembourser par le JAP (PJA-57)
    await this.registrations.log(
      tournamentId,
      null,
      status === 'CONFIRMED' ? 'payment.succeeded' : 'payment.after_release',
      { registrationId: reg.id, amountCents: created.amountCents, paymentId: created.id },
    )
    if (reg.contactEmail)
      await this.mail
        .send(
          receiptMail(
            reg.contactEmail,
            {
              club: reg.event.tournament.club,
              tournament: reg.event.tournament.name,
              event: eventLabel(reg.event),
              players: reg.team.members.map((m) => `${m.player.firstName} ${m.player.lastName}`),
              amountCents: created.amountCents,
              feeCents: reg.event.tournament.club.feePaidByPlayer ? created.feeCents : 0,
              paidAt: created.createdAt,
            },
            pickLocale(reg.locale),
          ),
        )
        .catch((error) => this.logger.error('Reçu non envoyé', error))
  }

  private confirmSpot(id: string) {
    return this.prisma.registration.update({
      where: { id },
      data: { offerExpiresAt: null, balanceCents: 0 },
    })
  }

  /** Un club ne peut faire valider, depuis son propre compte Stripe, que ses propres inscriptions. */
  private fromClub(club: { id: string; stripeAccountId: string | null }, account?: string) {
    if (!account || account === club.stripeAccountId) return true
    this.logger.warn(`Événement Stripe du compte ${account} ignoré pour le club ${club.id}`)
    return false
  }

  /**
   * Part réglée deux fois (un joueur paie pour les deux pendant que l'autre paie la sienne) : le
   * second paiement est rendu d'office pour les parts déjà soldées, frais compris.
   * `covered` : parts de la session, « id:montant » séparés par des virgules.
   */
  private async refundDuplicates(created: Payment, covered = '') {
    const parts = covered
      .split(',')
      .filter(Boolean)
      .map((x) => ({ id: x.split(':')[0] ?? '', cents: Number(x.split(':')[1]) }))
    if (!parts.length) return
    const { shares, payments } = await this.prisma.registration.findUniqueOrThrow({
      where: { id: created.registrationId },
      include: { shares: { orderBy: { createdAt: 'asc' } }, payments: true },
    })
    // Seulement les paiements d'avant : deux webhooks simultanés ne se remboursent pas l'un l'autre
    const earlier = payments.filter(
      (p) =>
        p.createdAt < created.createdAt ||
        (p.createdAt.getTime() === created.createdAt.getTime() && p.id < created.id),
    )
    const settled = new Set(
      shareBalances(shares, earlier)
        .filter((x) => x.paidCents > 0 && x.remainingCents === 0)
        .map((x) => x.id),
    )
    const twice = parts.filter((x) => settled.has(x.id))
    if (!twice.length) return
    const rest = parts.filter((x) => !settled.has(x.id))
    // Ce qui reste du paiement ne vaut plus que pour la part encore due
    if (rest.length === 1)
      await this.prisma.payment.update({
        where: { id: created.id },
        data: { shareId: rest[0]?.id ?? null },
      })
    const fee = (created.amountCents - parts.reduce((n, x) => n + x.cents, 0)) / parts.length
    await this.refund(
      created.id,
      {
        amountCents: rest.length ? twice.reduce((n, x) => n + x.cents + fee, 0) : undefined,
        reason: REFUND_REASONS.duplicate,
        refundFee: true,
      },
      null,
    ).catch((error) => this.logger.error('Remboursement automatique en échec', error))
  }

  private async failed(intent: Stripe.PaymentIntent, account?: string) {
    const registrationId = intent.metadata?.registrationId
    if (!registrationId) return
    const reg = await this.prisma.registration.findUnique({
      where: { id: registrationId },
      include: { event: { include: { tournament: { include: { club: true } } } } },
    })
    if (!reg || !this.fromClub(reg.event.tournament.club, account)) return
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

  /** Remboursement refusé après coup par la banque : l'argent est resté au club, Stripe fait foi. */
  private async refundFailed(refund: Stripe.Refund) {
    const intent = typeof refund.payment_intent === 'string' ? refund.payment_intent : null
    const p = intent && (await this.byIntent(intent))
    if (p) await this.syncFromStripe(p.registration.event.tournamentId, p.id)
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
      /** Part d'un joueur ; absente = pour la paire (tout ce qui reste). */
      shareId?: string
    },
  ) {
    if (await this.prisma.payment.count({ where: { clientRef: input.clientRef } })) return
    const reg = await this.prisma.registration.findFirst({
      where: { teamId: input.teamId, event: { tournamentId }, status: { not: 'WITHDRAWN' } },
    })
    if (!reg) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Paire introuvable' })
    const balances = await this.shares.balances(reg.id)
    const share = input.shareId ? balances.find((x) => x.id === input.shareId) : undefined
    if (input.shareId && !share)
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Joueur introuvable dans la paire',
      })
    const left = share ? share.remainingCents : balances.reduce((n, x) => n + x.remainingCents, 0)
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
          shareId: share?.id ?? null,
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
        shareId: share?.id ?? null,
        paymentId: created.id,
        method: input.method,
        amountCents: amount,
      })
    // Tout réglé sur place : la place tenue pour le paiement est confirmée
    if (created && reg.offerExpiresAt && (await this.shares.fullyPaid(reg.id)))
      await this.prisma.registration.update({
        where: { id: reg.id },
        data: { offerExpiresAt: null },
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

  /** Récapitulatif financier du tournoi : solde et état par paire et par joueur, total par mode. */
  async summary(tournamentId: string) {
    const regs = await this.prisma.registration.findMany({
      where: { event: { tournamentId, priceCents: { gt: 0 } }, status: { not: 'SOLO' } },
      include: {
        event: true,
        payments: { orderBy: { createdAt: 'asc' } },
        shares: { include: { rate: true } },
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
      .map((r) => {
        const shares = r.team.members
          .map((m) => r.shares.find((x) => x.playerId === m.playerId))
          .filter((x) => !!x)
        const shareDue = shares.reduce((n, x) => n + x.priceCents, 0)
        const cap = (p: { shareId: string | null }) =>
          shares.find((x) => x.id === p.shareId)?.priceCents ?? shareDue
        return {
          r,
          shares,
          shareDue,
          rows: r.payments.map((p) => ({ p, cents: credited(p, cap(p)) })),
        }
      })
      // Paire retirée sans paiement à suivre : hors du récapitulatif
      .filter(
        ({ r, rows }) =>
          r.status !== 'WITHDRAWN' || rows.some((x) => x.cents > 0 || x.p.refundedCents > 0),
      )
      .map(({ r, shares, shareDue, rows }) => {
        for (const { p, cents } of rows) totals[p.method] = (totals[p.method] ?? 0) + cents
        const sum = (keep: (m: string) => boolean) =>
          rows.filter((x) => keep(x.p.method)).reduce((s, x) => s + x.cents, 0)
        const onlineCents = sum((m) => m === 'ONLINE')
        const waivedCents = sum((m) => m === 'WAIVED')
        const onSiteCents = sum((m) => m !== 'ONLINE' && m !== 'WAIVED')
        const withdrawn = r.status === 'WITHDRAWN'
        const dueCents = withdrawn ? 0 : shareDue
        const creditedTotal = onlineCents + onSiteCents + waivedCents
        const refundedCents = r.payments.reduce((s, p) => s + p.refundedCents, 0)
        const remainingCents = Math.max(0, dueCents - creditedTotal)
        const has = (status: string) => r.payments.some((p) => p.status === status)
        const state: PairPaymentState = has('DISPUTED')
          ? 'litige'
          : creditedTotal - waivedCents > dueCents
            ? 'trop_percu'
            : remainingCents === 0 && dueCents > 0
              ? onlineCents + onSiteCents === 0
                ? 'offert'
                : 'paye'
              : creditedTotal > 0
                ? 'partiel'
                : has('DISPUTE_LOST') && !withdrawn
                  ? 'du'
                  : refundedCents > 0 || withdrawn
                    ? 'rembourse'
                    : has('FAILED')
                      ? 'echec'
                      : 'du'
        const balances = shareBalances(shares, r.payments)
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
          shares: shares.map((x, i) => {
            const member = r.team.members.find((m) => m.playerId === x.playerId)
            return {
              id: x.id,
              player: member ? printName(member.player, false) : '?',
              rateLabel: x.rate?.label ?? null,
              priceCents: x.priceCents,
              paidCents: balances[i]?.paidCents ?? 0,
              remainingCents: withdrawn ? 0 : (balances[i]?.remainingCents ?? 0),
            }
          }),
          payments: rows.map(({ p, cents }) => ({
            id: p.id,
            method: p.method,
            status: p.status,
            amountCents: cents,
            grossCents: p.amountCents,
            refundedCents: p.refundedCents,
            stripe: p.method === 'ONLINE',
            note: p.note,
            shareId: p.shareId,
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

/** Compte Stripe que cette clé ne peut plus lire : détaché, fermé, ou créé avec une autre clé. */
const isAccountGone = (error: unknown) =>
  ['account_invalid', 'resource_missing', 'not_found'].includes(
    (error as { code?: string } | null)?.code ?? '',
  )

/** État d'un paiement encaissé selon la part déjà rendue. */
function refundStatus(amountCents: number, refundedCents: number): PaymentStatus {
  if (refundedCents <= 0) return 'SUCCEEDED'
  return refundedCents >= amountCents ? 'REFUNDED' : 'PARTIALLY_REFUNDED'
}
