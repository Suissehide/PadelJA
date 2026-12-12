import { mailKit } from '@padelja/shared'
import type { MailContent } from '../mail/mail.service'

const { b, board, esc, mailPage, note, p, rows } = mailKit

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
  const lines: [string, string][] = [
    [`Inscription ${r.event}`, euros(r.amountCents - r.feeCents)],
    ...(r.feeCents ? [['Frais de service Padel JA', euros(r.feeCents)] as [string, string]] : []),
    ['Total payé', euros(r.amountCents)],
  ]
  return {
    to,
    subject: `Reçu d'inscription · ${r.tournament}`,
    text: `Reçu du ${date}\nPaire : ${r.players.join(' / ')}\n${lines.map(([l, v]) => `${l} : ${v}`).join('\n')}\n\nVendeur : ${seller.join(' · ')}\nPaiement traité par Stripe pour le compte du club.`,
    html: mailPage({
      title: 'Reçu d’inscription',
      context: r.club.name,
      preheader: `${euros(r.amountCents)} payés pour ${r.tournament}.`,
      body: `${p(`${b(r.tournament)}, ${esc(r.event)}<br>Paire ${b(r.players.join(' / '))}`)}
${board(euros(r.amountCents), `Payé le ${r.paidAt.toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long', timeStyle: 'short' })}`)}
${rows(lines, { total: true })}
${note(`Vendeur : ${seller.map(esc).join(', ')}.<br>Paiement traité par Stripe pour le compte du club. Garde cet e-mail comme justificatif.`)}`,
    }),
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
    html: mailPage({
      title: 'Remboursement',
      context: r.club,
      preheader: `${euros(r.amountCents)} reviennent sur ta carte sous 5 à 10 jours.`,
      body: `${p(`Ton inscription au tournoi ${b(r.tournament)} (${esc(r.event)}) est remboursée.`)}
${board(euros(r.amountCents), 'Sur ta carte sous 5 à 10 jours')}
${rows([['Motif', r.reason]])}
${note(`Vendeur : ${esc(r.club)}. Le délai dépend de ta banque.`)}`,
    }),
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
    html: mailPage({
      title: 'Paiement contesté',
      context: r.tournament,
      preheader: 'Réponds depuis Stripe avant l’échéance.',
      body: `${p(`Un joueur conteste un paiement du tournoi ${b(r.tournament)}.`)}
${board(euros(r.amountCents), `Motif Stripe : ${r.reason}`, { tone: 'alerte' })}
${p('Réponds depuis le tableau de bord Stripe du club avant l’échéance indiquée. Sans réponse, le montant est rendu au joueur.')}`,
      footer: 'Tu reçois cet e-mail parce que tu es administrateur du club.',
    }),
  }
}
