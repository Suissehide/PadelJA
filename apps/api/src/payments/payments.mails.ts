import type { MailContent } from '../mail/mail.service'

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c)
const euros = (cents: number) =>
  (cents / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })

/** Reçu d'inscription (PJA-56) : le club est le vendeur, ses mentions apparaissent sur le reçu. */
export function receiptMail(
  to: string,
  r: {
    club: { name: string; address: string | null; city: string | null; fftNumber: string | null }
    tournament: string
    event: string
    players: string[]
    amountCents: number
    /** Frais de service payés par le joueur (0 s'ils sont absorbés par le club). */
    feeCents: number
    paidAt: Date
  },
): MailContent {
  const date = r.paidAt.toLocaleString('fr-FR', { timeZone: 'Europe/Paris' })
  const seller = [
    r.club.name,
    [r.club.address, r.club.city].filter(Boolean).join(', '),
    r.club.fftNumber ? `Affiliation FFT ${r.club.fftNumber}` : '',
  ].filter(Boolean)
  const lines = [
    `Inscription ${r.tournament} · ${r.event} : ${euros(r.amountCents - r.feeCents)}`,
    ...(r.feeCents ? [`Frais de service Padel JA : ${euros(r.feeCents)}`] : []),
    `Total payé : ${euros(r.amountCents)}`,
  ]
  return {
    to,
    subject: `Reçu d'inscription · ${r.tournament}`,
    text: `Reçu du ${date}\nPaire : ${r.players.join(' / ')}\n${lines.join('\n')}\n\nVendeur : ${seller.join(' · ')}\nPaiement traité par Stripe pour le compte du club.`,
    html: `<div style="font-family:'IBM Plex Mono',monospace;background:#F2EFE8;padding:32px;color:#111">
<p style="font:400 32px/1 Anton,Impact,sans-serif;text-transform:uppercase;margin:0 0 16px;border-bottom:4px solid #111;padding-bottom:12px">Reçu d'inscription</p>
<p>Le ${esc(date)} · paire ${esc(r.players.join(' / '))}</p>
${lines.map((l) => `<p>${esc(l)}</p>`).join('')}
<p style="color:#555;font-size:12px">Vendeur : ${esc(seller.join(' · '))}. Paiement traité par Stripe pour le compte du club.</p>
</div>`,
  }
}

/** Reçu de remboursement (PJA-57), avec le motif : désistement, épreuve annulée, décision du JAP. */
export function refundMail(
  to: string,
  r: { club: string; tournament: string; event: string; amountCents: number; reason: string },
): MailContent {
  const line = `${euros(r.amountCents)} remboursés sur ton inscription ${r.tournament} · ${r.event}`
  return {
    to,
    subject: `Remboursement · ${r.tournament}`,
    text: `${line}.\nMotif : ${r.reason}\nLe montant revient sur ta carte sous 5 à 10 jours.\nVendeur : ${r.club}`,
    html: `<div style="font-family:'IBM Plex Mono',monospace;background:#F2EFE8;padding:32px;color:#111">
<p style="font:400 32px/1 Anton,Impact,sans-serif;text-transform:uppercase;margin:0 0 16px;border-bottom:4px solid #111;padding-bottom:12px">Remboursement</p>
<p>${esc(line)}.</p><p>Motif : ${esc(r.reason)}</p>
<p style="color:#555;font-size:12px">Le montant revient sur ta carte sous 5 à 10 jours. Vendeur : ${esc(r.club)}.</p>
</div>`,
  }
}

/** Litige ouvert (PJA-57) : les admins du club sont prévenus pour répondre à temps. */
export function disputeMail(
  to: string[],
  r: { tournament: string; amountCents: number; reason: string },
): MailContent {
  return {
    to: to.join(', '),
    subject: `Litige sur un paiement · ${r.tournament}`,
    text: `Un joueur conteste un paiement de ${euros(r.amountCents)} (${r.tournament}), motif Stripe : ${r.reason}.\nRéponds depuis le tableau de bord Stripe du club avant l'échéance indiquée.`,
    html: `<p>Un joueur conteste un paiement de <b>${esc(euros(r.amountCents))}</b> (${esc(r.tournament)}), motif Stripe : ${esc(r.reason)}.</p><p>Réponds depuis le tableau de bord Stripe du club avant l'échéance indiquée.</p>`,
  }
}
