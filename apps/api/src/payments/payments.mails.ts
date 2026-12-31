import { formatMoney, type Locale, type MessageKey, mailKit, translateLabel } from '@padelja/shared'
import { mailText } from '../mail/mail.i18n'
import type { MailContent } from '../mail/mail.service'

const { b, board, esc, mailPage, note, p, rows } = mailKit

const money = (locale: Locale, cents: number) => formatMoney(locale, cents, { cents: true })
const euros = (cents: number) => money('fr', cents)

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
  locale: Locale,
): MailContent {
  const t = mailText(locale)
  const event = translateLabel(locale, r.event)
  const total = money(locale, r.amountCents)
  const pair = r.players.join(' / ')
  const seller = [
    r.club.name,
    [r.club.address, r.club.city].filter(Boolean).join(', '),
    r.club.fftNumber ? t('mail.receipt.fftNumber', { n: r.club.fftNumber }) : '',
  ].filter(Boolean)
  const lines: [string, string][] = [
    [t('mail.receipt.entry', { event }), money(locale, r.amountCents - r.feeCents)],
    ...(r.feeCents ? [[t('mail.receipt.fee'), money(locale, r.feeCents)] as [string, string]] : []),
    [t('mail.receipt.total'), total],
  ]
  const paidOn = t('mail.receipt.paidOn', {
    date: t.date(r.paidAt, { dateStyle: 'long', timeStyle: 'short' }),
  })
  return {
    to,
    subject: t('mail.receipt.subject', { tournament: r.tournament }),
    text: `${t('mail.receipt.of', { date: t.date(r.paidAt, {}) })}\n${t('mail.pairLine', { pair })}\n${lines.map(([l, v]) => `${l} : ${v}`).join('\n')}\n\n${t('mail.receipt.seller', { seller: seller.join(' · ') })}\n${t('mail.receipt.stripe')}`,
    html: mailPage({
      lang: locale,
      title: t('mail.receipt.title'),
      context: r.club.name,
      preheader: t('mail.receipt.preheader', { amount: total, tournament: r.tournament }),
      body: `${p(`${b(r.tournament)}, ${esc(event)}<br>${esc(t('mail.pair'))} ${b(pair)}`)}
${board(total, paidOn)}
${rows(lines, { total: true })}
${note(`${esc(t('mail.receipt.seller', { seller: seller.join(', ') }))}.<br>${esc(t('mail.receipt.stripe'))} ${esc(t('mail.receipt.keep'))}`)}`,
    }),
  }
}

/** Motifs posés par le système, enregistrés en français au journal ; un motif du JAP part tel quel. */
export const REFUND_REASONS = {
  late: 'Place libérée avant le paiement',
  unpaid: 'Place libérée : la paire n’a pas été réglée à temps',
  withdrawal: 'Désistement dans le délai du club',
  cancelled: 'Épreuve annulée',
  duplicate: 'Part déjà réglée par un autre paiement',
  tournament: 'Tournoi annulé',
  postponed: 'Tournoi reporté, nouvelle date refusée',
} as const
const reasonKey = (reason: string): MessageKey | null => {
  const auto = (Object.keys(REFUND_REASONS) as (keyof typeof REFUND_REASONS)[]).find(
    (k) => REFUND_REASONS[k] === reason,
  )
  return auto ? `mail.refund.auto.${auto}` : null
}

/** Reçu de remboursement (PJA-57), avec le motif : désistement, épreuve annulée, décision du JAP. */
export function refundMail(
  to: string,
  r: { club: string; tournament: string; event: string; amountCents: number; reason: string },
  locale: Locale,
): MailContent {
  const t = mailText(locale)
  const event = translateLabel(locale, r.event)
  const amount = money(locale, r.amountCents)
  const auto = reasonKey(r.reason)
  const reason = auto ? t(auto) : r.reason
  const seller = t('mail.receipt.seller', { seller: r.club })
  return {
    to,
    subject: t('mail.refund.subject', { tournament: r.tournament }),
    text: `${t('mail.refund.line', { amount, tournament: r.tournament, event })}.\n${t('mail.refund.reasonLine', { reason })}\n${t('mail.refund.delay')}\n${seller}`,
    html: mailPage({
      lang: locale,
      title: t('mail.refund.title'),
      context: r.club,
      preheader: t('mail.refund.preheader', { amount }),
      body: `${p(esc(t('mail.refund.body', { tournament: r.tournament, event })))}
${board(amount, t('mail.refund.board'))}
${rows([[t('mail.refund.reason'), reason]])}
${note(`${esc(seller)}. ${esc(t('mail.refund.bank'))}`)}`,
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
