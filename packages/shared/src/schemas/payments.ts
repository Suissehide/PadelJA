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
})
export const feePolicySchema = z.object({ feePaidByPlayer: z.boolean() })
export const redirectUrlSchema = z.object({ url: z.string() })

export type ClubPayments = z.infer<typeof clubPaymentsSchema>
