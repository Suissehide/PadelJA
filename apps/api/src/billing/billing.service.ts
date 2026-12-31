import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common'
import {
  type BillingSimulation,
  type ClubBilling,
  isSubscribed,
  PRO_PRICE_CENTS,
} from '@padelja/shared'
import Stripe from 'stripe'
import { loadEnv } from '../config/env'
import type { Club } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'

const conflict = (code: string, message: string) => new ConflictException({ code, message })
const DAY = 86_400_000

type SubscriptionState = {
  status: string | null
  periodEnd: Date | null
  cancelAt: Date | null
  customerId?: string | null
  subscriptionId?: string | null
}

/**
 * Abonnement Club Pro (Stripe Billing, sur le compte de la plateforme, à part de Stripe Connect) :
 * Checkout en mode abonnement, portail client pour la carte, les factures et la résiliation, et un
 * webhook signé qui tient à jour l'état de l'abonnement et `Club.pro`. Le Club Pro offert depuis
 * /plateforme (`proManual`) reste ouvert quoi qu'il arrive à l'abonnement.
 *
 * Sans Stripe configuré, hors production, l'abonnement se simule (mêmes transitions, sans réseau).
 */
@Injectable()
export class BillingService {
  private readonly logger = new Logger('Abonnement')
  private readonly env = loadEnv()
  private stripe?: Stripe

  constructor(private readonly prisma: PrismaService) {}

  private get mode(): ClubBilling['mode'] {
    // Sans secret de webhook, un club paierait sans que son Club Pro s'ouvre : abonnement fermé
    const { STRIPE_SECRET_KEY, STRIPE_PRO_PRICE_ID, STRIPE_BILLING_WEBHOOK_SECRET } = this.env
    if (STRIPE_SECRET_KEY && STRIPE_PRO_PRICE_ID && STRIPE_BILLING_WEBHOOK_SECRET) return 'stripe'
    return this.env.NODE_ENV === 'production' ? 'off' : 'simulation'
  }

  private client() {
    const key = this.env.STRIPE_SECRET_KEY
    if (this.stripe) return this.stripe
    if (!key) throw conflict('BILLING_DISABLED', 'L’abonnement Club Pro n’est pas configuré')
    this.stripe = new Stripe(key)
    return this.stripe
  }

  private async club(clubId: string) {
    const club = await this.prisma.club.findUnique({ where: { id: clubId } })
    if (!club) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Club introuvable' })
    return club
  }

  private back(query = '') {
    return `${this.env.APP_URL}/abonnement${query}`
  }

  async status(clubId: string): Promise<ClubBilling> {
    const club = await this.club(clubId)
    const { invoices, paymentMethod } = await this.invoices(club)
    return {
      mode: this.mode,
      pro: club.pro,
      manual: club.proManual,
      status: club.proStatus,
      renewsAt: club.proPeriodEnd?.toISOString() ?? null,
      cancelAt: club.proCancelAt?.toISOString() ?? null,
      priceCents: PRO_PRICE_CENTS,
      portal: this.mode === 'stripe' && !!club.stripeCustomerId,
      invoices,
      paymentMethod,
    }
  }

  /** Factures et moyen de paiement lus chez Stripe ; une panne Stripe ne bloque pas l'écran. */
  private async invoices(club: Club): Promise<Pick<ClubBilling, 'invoices' | 'paymentMethod'>> {
    if (this.mode === 'simulation')
      return isSubscribed(club.proStatus) || club.proStatus === 'canceled'
        ? {
            invoices: [
              {
                id: 'simulation',
                number: 'SIMULATION-0001',
                date: new Date(
                  (club.proPeriodEnd?.getTime() ?? Date.now()) - 30 * DAY,
                ).toISOString(),
                amountCents: PRO_PRICE_CENTS,
                pdfUrl: null,
              },
            ],
            paymentMethod: 'Carte de test •••• 4242',
          }
        : { invoices: [], paymentMethod: null }
    if (this.mode !== 'stripe' || !club.stripeCustomerId)
      return { invoices: [], paymentMethod: null }
    try {
      const stripe = this.client()
      const [list, customer] = await Promise.all([
        stripe.invoices.list({ customer: club.stripeCustomerId, limit: 12 }),
        stripe.customers.retrieve(club.stripeCustomerId, {
          expand: ['invoice_settings.default_payment_method'],
        }),
      ])
      let method = customer.deleted ? null : customer.invoice_settings.default_payment_method
      if (!method && club.stripeSubscriptionId)
        method = (
          await stripe.subscriptions.retrieve(club.stripeSubscriptionId, {
            expand: ['default_payment_method'],
          })
        ).default_payment_method
      return {
        invoices: list.data
          .filter((i) => i.status === 'paid' || i.status === 'open')
          .map((i) => ({
            id: i.id ?? '',
            number: i.number ?? i.id ?? '',
            date: new Date(i.created * 1000).toISOString(),
            amountCents: i.total,
            pdfUrl: i.invoice_pdf ?? i.hosted_invoice_url ?? null,
          })),
        paymentMethod: typeof method === 'object' && method ? methodLabel(method) : null,
      }
    } catch (e) {
      this.logger.warn(`Factures Stripe illisibles pour ${club.id} : ${(e as Error).message}`)
      return { invoices: [], paymentMethod: null }
    }
  }

  /** Page de paiement Stripe Checkout (abonnement mensuel) ; en simulation, l'abonnement démarre tout de suite. */
  async checkout(clubId: string, email: string) {
    const club = await this.club(clubId)
    if (isSubscribed(club.proStatus))
      throw conflict('ALREADY_SUBSCRIBED', 'Le club est déjà abonné : gère l’abonnement en cours')
    if (this.mode === 'off')
      throw conflict('BILLING_DISABLED', 'L’abonnement Club Pro n’est pas encore ouvert')
    if (this.mode === 'simulation') {
      await this.simulate(clubId, { event: 'subscribe' })
      return { url: this.back('?abonnement=ok') }
    }
    const stripe = this.client()
    // Client Stripe créé d'abord : le portail fonctionne même si le webhook arrive en retard
    const customerId =
      club.stripeCustomerId ??
      (
        await this.prisma.club.update({
          where: { id: clubId },
          data: {
            stripeCustomerId: (
              await stripe.customers.create(
                { name: club.name, email, metadata: { clubId } },
                { idempotencyKey: `pro-customer:${clubId}` },
              )
            ).id,
          },
        })
      ).stripeCustomerId
    const tax = this.env.STRIPE_PRO_TAX_RATE_ID
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId ?? undefined,
      // Facture au nom et à l'adresse du club, numéro de TVA intracommunautaire si le club en a un
      customer_update: { name: 'auto', address: 'auto' },
      billing_address_collection: 'required',
      tax_id_collection: { enabled: true },
      allow_promotion_codes: true,
      locale: 'fr',
      line_items: [
        {
          price: this.env.STRIPE_PRO_PRICE_ID,
          quantity: 1,
          ...(tax ? { tax_rates: [tax] } : {}),
        },
      ],
      client_reference_id: clubId,
      metadata: { clubId },
      subscription_data: { metadata: { clubId } },
      success_url: this.back('?abonnement=ok'),
      cancel_url: this.back(),
    })
    return { url: session.url ?? this.back() }
  }

  /** Portail client Stripe : carte bancaire, factures, résiliation. */
  async portal(clubId: string) {
    const club = await this.club(clubId)
    if (this.mode === 'simulation')
      throw conflict(
        'BILLING_SIMULATION',
        'Portail Stripe indisponible en simulation : utilise les boutons de test',
      )
    if (this.mode === 'off' || !club.stripeCustomerId)
      throw conflict('NO_SUBSCRIPTION', 'Aucun abonnement à gérer pour ce club')
    const session = await this.client().billingPortal.sessions.create({
      customer: club.stripeCustomerId,
      return_url: this.back(),
      locale: 'fr',
    })
    return { url: session.url }
  }

  /** Transitions d'abonnement sans Stripe (dev, tests) : refusées dès que Stripe est configuré. */
  async simulate(clubId: string, { event }: BillingSimulation) {
    if (this.mode !== 'simulation')
      throw conflict('BILLING_NOT_SIMULATED', 'Simulation réservée au développement sans Stripe')
    const club = await this.club(clubId)
    const periodEnd = club.proPeriodEnd ?? new Date(Date.now() + 30 * DAY)
    const next: Record<BillingSimulation['event'], SubscriptionState> = {
      subscribe: { status: 'active', periodEnd: new Date(Date.now() + 30 * DAY), cancelAt: null },
      cancel: { status: club.proStatus, periodEnd, cancelAt: periodEnd },
      resume: { status: club.proStatus, periodEnd, cancelAt: null },
      past_due: { status: 'past_due', periodEnd, cancelAt: club.proCancelAt },
      end: { status: 'canceled', periodEnd: null, cancelAt: null },
    }
    await this.apply(club, next[event])
    return this.status(clubId)
  }

  // ---------- Webhook (compte de la plateforme) ----------

  /** Point d'entrée du webhook « votre compte » : signature vérifiée sur le corps brut. */
  async webhook(raw: Buffer | undefined, signature: string | undefined) {
    const secret = this.env.STRIPE_BILLING_WEBHOOK_SECRET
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

  /** Traitement d'un événement ; rejouable, et sans effet si les événements arrivent dans le désordre. */
  async handle(event: Stripe.Event) {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object
        if (session.mode !== 'subscription') return
        const clubId = session.metadata?.clubId ?? session.client_reference_id
        const subscriptionId = idOf(session.subscription)
        if (!clubId || !subscriptionId) return
        await this.prisma.club.updateMany({
          where: { id: clubId },
          data: { stripeCustomerId: idOf(session.customer), stripeSubscriptionId: subscriptionId },
        })
        // État lu chez Stripe : l'événement customer.subscription.created peut arriver après
        if (this.env.STRIPE_SECRET_KEY)
          await this.sync(await this.client().subscriptions.retrieve(subscriptionId), clubId)
        return
      }
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted':
        return this.sync(event.data.object)
      default:
        return
    }
  }

  private async sync(sub: Stripe.Subscription, clubId?: string) {
    const customerId = idOf(sub.customer)
    const club = await this.prisma.club.findFirst({
      where: clubId
        ? { id: clubId }
        : {
            OR: [
              { stripeSubscriptionId: sub.id },
              ...(customerId ? [{ stripeCustomerId: customerId }] : []),
              ...(sub.metadata?.clubId ? [{ id: sub.metadata.clubId }] : []),
            ],
          },
    })
    if (!club) {
      this.logger.warn(`Abonnement ${sub.id} sans club correspondant`)
      return
    }
    // Un ancien abonnement qui se termine ne coupe pas celui qui l'a remplacé
    if (
      club.stripeSubscriptionId &&
      club.stripeSubscriptionId !== sub.id &&
      !isSubscribed(sub.status)
    )
      return
    const periodEnd = sub.items.data[0]?.current_period_end
    const cancelAt = sub.cancel_at ?? (sub.cancel_at_period_end ? periodEnd : null)
    await this.apply(club, {
      status: sub.status,
      periodEnd: periodEnd ? new Date(periodEnd * 1000) : null,
      cancelAt: cancelAt && isSubscribed(sub.status) ? new Date(cancelAt * 1000) : null,
      customerId,
      subscriptionId: sub.id,
    })
  }

  /** Enregistre l'état de l'abonnement et recalcule `pro` ; journalise l'ouverture ou la fermeture. */
  private async apply(club: Club, s: SubscriptionState) {
    const pro = club.proManual || isSubscribed(s.status)
    await this.prisma.club.update({
      where: { id: club.id },
      data: {
        pro,
        proStatus: s.status,
        proPeriodEnd: s.periodEnd,
        proCancelAt: s.cancelAt,
        ...(s.customerId ? { stripeCustomerId: s.customerId } : {}),
        ...(s.subscriptionId ? { stripeSubscriptionId: s.subscriptionId } : {}),
      },
    })
    if (pro !== club.pro)
      await this.prisma.auditLog.create({
        data: {
          actorId: 'stripe',
          action: 'club.pro',
          target: club.id,
          before: { pro: club.pro },
          after: { pro, status: s.status },
        },
      })
  }
}

/** Libellé court d'un moyen de paiement, sans jamais plus que les 4 derniers chiffres. */
const methodLabel = (m: Stripe.PaymentMethod) => {
  if (m.type === 'card' && m.card)
    return `Carte ${m.card.brand.charAt(0).toUpperCase()}${m.card.brand.slice(1)} •••• ${m.card.last4}`
  if (m.type === 'sepa_debit' && m.sepa_debit)
    return `Prélèvement SEPA · ${m.sepa_debit.country ?? ''}•• •••• ${m.sepa_debit.last4 ?? ''}`
  return m.type
}

const idOf = (v: string | { id: string } | null | undefined) =>
  typeof v === 'string' ? v : (v?.id ?? null)
