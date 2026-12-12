import { z } from 'zod'

/** Prix de l'abonnement Club Pro, en centimes HT par mois (grille tarifaire). */
export const PRO_PRICE_CENTS = 2900

/** Statuts Stripe qui gardent le Club Pro ouvert : en cours, essai, ou paiement en échec (relances Stripe). */
export const ACTIVE_SUBSCRIPTION_STATUSES = ['active', 'trialing', 'past_due'] as const
export const isSubscribed = (status: string | null | undefined) =>
  !!status && (ACTIVE_SUBSCRIPTION_STATUSES as readonly string[]).includes(status)

/** Abonnement Club Pro d'un club (Stripe Billing) : état lu par l'écran « Abonnement ». */
export const clubBillingSchema = z.object({
  /** stripe : paiement réel ; simulation : Stripe non configuré hors production (boutons de test) ; off : indisponible. */
  mode: z.enum(['stripe', 'simulation', 'off']),
  /** Club Pro ouvert (abonnement en cours ou offert). */
  pro: z.boolean(),
  /** Offert par la plateforme. */
  manual: z.boolean(),
  /** Statut Stripe de l'abonnement, null si le club ne s'est jamais abonné. */
  status: z.string().nullable(),
  /** Prochain prélèvement (fin de la période payée). */
  renewsAt: z.string().nullable(),
  /** Fin programmée après résiliation. */
  cancelAt: z.string().nullable(),
  priceCents: z.number().int(),
  /** Le portail client Stripe est disponible (le club a un compte client). */
  portal: z.boolean(),
  /** Factures Stripe de l'abonnement, les plus récentes d'abord (12 au plus). */
  invoices: z.array(
    z.object({
      id: z.string(),
      number: z.string(),
      date: z.string(),
      amountCents: z.number().int(),
      /** PDF hébergé par Stripe ; null en simulation. */
      pdfUrl: z.string().nullable(),
    }),
  ),
  /** Moyen de paiement par défaut (« Carte Visa •••• 4242 », « Prélèvement SEPA · FR76 •••• 4417 »). */
  paymentMethod: z.string().nullable(),
})
export type ClubBilling = z.infer<typeof clubBillingSchema>

/** Événements simulés sans Stripe (dev et tests). */
export const billingSimulationSchema = z.object({
  event: z.enum(['subscribe', 'cancel', 'resume', 'past_due', 'end']),
})
export type BillingSimulation = z.infer<typeof billingSimulationSchema>
