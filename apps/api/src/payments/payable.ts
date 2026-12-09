/** Épreuve payée en ligne : prix non nul et compte Stripe du club actif (PJA-56). */
export const isPayable = (
  event: { priceCents: number },
  club: { stripeAccountId: string | null; stripeChargesEnabled: boolean },
) => event.priceCents > 0 && !!club.stripeAccountId && club.stripeChargesEnabled

/** Délai pour payer une place tenue : celui de l'épreuve, 24 h s'il vaut 0 (promotion directe). */
export const payHours = (event: { offerHours: number }) => event.offerHours || 24

/** Montant payé par la paire : prix, plus les frais de service si le joueur les paie. */
export const amountDue = (
  event: { priceCents: number },
  club: { feePaidByPlayer: boolean },
  feeCents: number,
) => event.priceCents + (club.feePaidByPlayer ? feeCents : 0)

/**
 * Part du prix réglée par un paiement (PJA-58) : net des remboursements, frais de service exclus
 * (un paiement en ligne n'est jamais compté au-delà du prix). Échecs et attentes ne comptent pas.
 */
export const creditedCents = (
  p: { method: string; status: string; amountCents: number; refundedCents: number },
  priceCents: number,
) => {
  if (!['SUCCEEDED', 'PARTIALLY_REFUNDED', 'DISPUTED'].includes(p.status)) return 0
  const net = p.amountCents - p.refundedCents
  return p.method === 'ONLINE' ? Math.min(net, priceCents) : net
}
