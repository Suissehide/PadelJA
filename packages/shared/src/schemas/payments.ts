import { z } from 'zod'

/** Paiement en ligne du club (PJA-56) : état du compte Stripe Connect et réglage des frais. */
export const clubPaymentsSchema = z.object({
  /** Paiement en ligne configuré sur la plateforme (clé Stripe présente). */
  available: z.boolean(),
  connected: z.boolean(),
  chargesEnabled: z.boolean(),
  feePaidByPlayer: z.boolean(),
  /** Frais de service Padel JA par paire, en centimes. */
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
export const cancelEventResultSchema = z.object({
  withdrawn: z.number().int(),
  refunded: z.number().int(),
})

/** Règle de remboursement affichée à l'inscription. */
export function refundPolicyText(days: number | null, retainedCents: number) {
  if (days === null)
    return 'Pas de remboursement automatique en cas de désistement : voir avec le club.'
  const retained = retainedCents
    ? `, ${(retainedCents / 100).toFixed(2).replace('.', ',')} € retenus`
    : ''
  return `Désistement remboursé jusqu'à ${days} jour${days > 1 ? 's' : ''} avant le tournoi${retained}.`
}
export const redirectUrlSchema = z.object({ url: z.string() })

export type ClubPayments = z.infer<typeof clubPaymentsSchema>

// ---------- Encaissements sur place (PJA-58) ----------

export const ON_SITE_METHODS = ['CASH', 'CARD_ON_SITE', 'CHECK', 'TRANSFER'] as const
export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  ONLINE: 'En ligne',
  CASH: 'Espèces',
  CARD_ON_SITE: 'CB',
  CHECK: 'Chèque',
  TRANSFER: 'Virement',
}
export const onSitePaymentSchema = z.object({
  teamId: z.string(),
  method: z.enum(ON_SITE_METHODS),
  /** Absent = tout le reste dû. */
  amountCents: z.number().int().positive().optional(),
  /** Référence de l'appareil : un rejeu hors ligne n'encaisse pas deux fois. */
  clientRef: z.string().min(8).max(64),
})
export const cashSummarySchema = z.object({
  pairs: z.array(
    z.object({
      registrationId: z.string(),
      team: z.string(),
      event: z.string(),
      dueCents: z.number().int(),
      onlineCents: z.number().int(),
      onSiteCents: z.number().int(),
      remainingCents: z.number().int(),
      /** Déjà remboursé à la paire (en ligne). */
      refundedCents: z.number().int(),
      payments: z.array(
        z.object({
          id: z.string(),
          method: z.string(),
          amountCents: z.number().int(),
          at: z.string(),
        }),
      ),
    }),
  ),
  /** Total par mode (ONLINE, CASH, CARD_ON_SITE, CHECK, TRANSFER), sur place, reste dû, remboursé, litiges (nombre). */
  totals: z.record(z.string(), z.number().int()),
})
export type CashSummary = z.infer<typeof cashSummarySchema>
