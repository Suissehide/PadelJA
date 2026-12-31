import { z } from 'zod'
import { DEFAULT_LOCALE, formatMoney, type Locale, translate, translatePlural } from '../i18n'

/** Paiement en ligne du club (PJA-56) : état du compte Stripe Connect et réglage des frais. */
export const clubPaymentsSchema = z.object({
  /** Paiement en ligne configuré sur la plateforme (clé Stripe et secret du webhook présents). */
  available: z.boolean(),
  connected: z.boolean(),
  chargesEnabled: z.boolean(),
  feePaidByPlayer: z.boolean(),
  /** Frais de service Padel JA par joueur, en centimes. */
  feeCents: z.number().int(),
  /** Remboursement d'un désistement jusqu'à N jours avant le tournoi ; null = pas automatique. */
  refundDeadlineDays: z.number().int().nullable(),
  refundRetainedCents: z.number().int(),
  /** Litiges ouverts sur les paiements du club (PJA-57). */
  disputes: z.array(
    z.object({
      paymentId: z.string(),
      tournament: z.string(),
      amountCents: z.number().int(),
      createdAt: z.string(),
    }),
  ),
})
export const paymentPolicySchema = z.object({
  feePaidByPlayer: z.boolean().optional(),
  refundDeadlineDays: z.number().int().min(0).max(60).nullable().optional(),
  refundRetainedCents: z.number().int().min(0).max(10_000).optional(),
})
export const refundSchema = z.object({
  /** Partiel ; absent = tout ce qui reste à rembourser. */
  amountCents: z.number().int().positive().optional(),
  reason: z.string().trim().min(3).max(200),
})
export const refundResultSchema = z.object({ refundedCents: z.number().int(), status: z.string() })
/** Paiement en ligne relu sur Stripe : remboursements et litiges faits hors de Padel JA. */
export const paymentSyncSchema = refundResultSchema
export const cancelEventResultSchema = z.object({
  withdrawn: z.number().int(),
  refunded: z.number().int(),
})

/** Règle de remboursement affichée à l'inscription. */
export function refundPolicyText(
  days: number | null,
  retainedCents: number,
  locale: Locale = DEFAULT_LOCALE,
) {
  if (days === null) return translate(locale, 'refund.none')
  const retained = retainedCents
    ? translate(locale, 'refund.retained', {
        amount: formatMoney(locale, retainedCents, { cents: true }),
      })
    : ''
  return translatePlural(locale, 'refund.policy', days, { retained })
}
export const redirectUrlSchema = z.object({ url: z.string() })
/** Retour de Stripe Checkout : lien de gestion ou de paiement d'un joueur, et session à valider. */
export const confirmCheckoutSchema = z.object({
  token: z.string().min(20).max(80),
  sessionId: z.string().regex(/^cs_\w{1,200}$/),
})

export type ClubPayments = z.infer<typeof clubPaymentsSchema>

// ---------- Encaissements sur place (PJA-58) ----------

export const ON_SITE_METHODS = ['CASH', 'CARD_ON_SITE', 'CHECK', 'TRANSFER'] as const
/** Saisies du JAP dans la caisse : les modes sur place, plus « offert » (exonération, sans argent). */
export const MANUAL_METHODS = [...ON_SITE_METHODS, 'WAIVED'] as const
export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  ONLINE: 'En ligne',
  CASH: 'Espèces',
  CARD_ON_SITE: 'CB',
  CHECK: 'Chèque',
  TRANSFER: 'Virement',
  WAIVED: 'Offert',
}
/** État d'un paiement, tel que la caisse l'affiche. */
export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  PENDING: 'En attente',
  SUCCEEDED: 'Encaissé',
  FAILED: 'Échec',
  REFUNDED: 'Remboursé',
  PARTIALLY_REFUNDED: 'Remboursé en partie',
  DISPUTED: 'Litige en cours',
  DISPUTE_LOST: 'Litige perdu',
  CANCELLED: 'Annulé',
}
/**
 * État d'une paire dans la caisse : à régler, payée en partie, payée, offerte, remboursée,
 * en litige, paiement en ligne en échec, ou trop-perçu (paire retirée ou payée deux fois).
 */
export const PAIR_PAYMENT_STATES = [
  'du',
  'partiel',
  'paye',
  'offert',
  'rembourse',
  'litige',
  'echec',
  'trop_percu',
] as const
export type PairPaymentState = (typeof PAIR_PAYMENT_STATES)[number]

export const onSitePaymentSchema = z.object({
  teamId: z.string(),
  method: z.enum(MANUAL_METHODS),
  /** Absent = tout le reste dû. */
  amountCents: z.number().int().positive().optional(),
  /** Référence de l'appareil : un rejeu hors ligne n'encaisse pas deux fois. */
  clientRef: z.string().min(8).max(64),
  /** Motif (offert : wild card, organisateur…). */
  note: z.string().trim().max(200).optional(),
  /** Part d'un joueur ; absente = pour la paire (tout ce qui reste). */
  shareId: z.string().optional(),
})
/**
 * Correction d'un encaissement saisi à la main (jamais un paiement en ligne, que Stripe tient) :
 * mode, montant, part rendue à la paire, annulation ou rétablissement.
 */
export const updatePaymentSchema = z.object({
  method: z.enum(MANUAL_METHODS).optional(),
  amountCents: z.number().int().positive().max(1_000_000).optional(),
  /** Part rendue à la paire de la main à la main ; 0 annule un remboursement sur place. */
  refundedCents: z.number().int().min(0).optional(),
  /** CANCELLED annule la saisie, SUCCEEDED la rétablit. */
  status: z.enum(['SUCCEEDED', 'CANCELLED']).optional(),
  note: z.string().trim().max(200).nullable().optional(),
})
export const cashSummarySchema = z.object({
  pairs: z.array(
    z.object({
      registrationId: z.string(),
      teamId: z.string(),
      team: z.string(),
      event: z.string(),
      /** Paire retirée (désistée, épreuve annulée) : elle ne doit plus rien. */
      withdrawn: z.boolean(),
      state: z.enum(PAIR_PAYMENT_STATES),
      dueCents: z.number().int(),
      onlineCents: z.number().int(),
      onSiteCents: z.number().int(),
      /** Part offerte par l'organisateur. */
      waivedCents: z.number().int(),
      remainingCents: z.number().int(),
      /** Déjà remboursé à la paire (en ligne et sur place). */
      refundedCents: z.number().int(),
      /** Part de chaque joueur : chacun règle la sienne (en ligne ou sur place). */
      shares: z.array(
        z.object({
          id: z.string(),
          player: z.string(),
          rateLabel: z.string().nullable(),
          priceCents: z.number().int(),
          paidCents: z.number().int(),
          remainingCents: z.number().int(),
        }),
      ),
      /** Tous les paiements, annulés et en échec compris, pour l'historique et les corrections. */
      payments: z.array(
        z.object({
          id: z.string(),
          method: z.string(),
          status: z.string(),
          /** Part du prix réglée par ce paiement, nette des remboursements (0 s'il ne compte pas). */
          amountCents: z.number().int(),
          /** Montant reçu à l'origine (frais de service compris en ligne). */
          grossCents: z.number().int(),
          refundedCents: z.number().int(),
          /** Tenu par Stripe : remboursement par Stripe seulement, pas de correction à la main. */
          stripe: z.boolean(),
          note: z.string().nullable(),
          /** Part du joueur réglée ; null = pour la paire. */
          shareId: z.string().nullable(),
          at: z.string(),
        }),
      ),
    }),
  ),
  /** Total par mode (ONLINE, CASH, CARD_ON_SITE, CHECK, TRANSFER, WAIVED), sur place, reste dû, remboursé, litiges (nombre), trop-perçu. */
  totals: z.record(z.string(), z.number().int()),
})
export type CashSummary = z.infer<typeof cashSummarySchema>
export type CashPair = CashSummary['pairs'][number]
export type CashPayment = CashPair['payments'][number]
export type CashShare = CashPair['shares'][number]
