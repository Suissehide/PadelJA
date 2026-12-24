import { formatMoney, type Locale, type MessageKey, mailKit, translateLabel } from '@padelja/shared'
import { type MailText, mailText } from '../mail/mail.i18n'
import type { MailContent } from '../mail/mail.service'

const { b, board, button, esc, list, mailPage, note, p, quote } = mailKit

const STATES = ['SOLO', 'WAITLIST', 'PENDING_VALIDATION', 'WITHDRAWN'] as const
/** L'état d'une inscription vu du joueur : au tableau, wild card ou qualifications, elle est enregistrée. */
const known = (status: string) => STATES.find((s) => s === status) ?? 'CONFIRMED'

const stateOf = (t: MailText, status: string, rank: number | null) =>
  t(`mail.state.${known(status)}`, { rank: rank ?? '?' })
/** L'état en deux ou trois mots, pour le panneau. */
const boardOf = (t: MailText, status: string, rank: number | null) =>
  t(`mail.board.${known(status)}`, { rank: rank ?? '?' })
/** La conséquence pour le joueur, sous le panneau. */
const nextOf = (t: MailText, status: string) => t(`mail.next.${known(status)}`)

/** Échéance au panneau : l'heure en grand, le jour dessous. */
const deadline = (t: MailText, d: Date, key: MessageKey, amount = '') =>
  board(
    t.hour(d),
    t(key, { amount, date: t.date(d, { weekday: 'long', day: 'numeric', month: 'long' }) }),
    { tone: 'alerte' },
  )

const GENDER = { MEN: 'Messieurs', WOMEN: 'Dames', MIXED: 'Mixte' } as const
/** « P100 Messieurs » */
export const eventLabel = (e: { category: string; gender: keyof typeof GENDER }) =>
  `${e.category} ${GENDER[e.gender]}`

type WaitlistKind = 'OFFER' | 'PROMOTED' | 'PAY' | 'EXPIRED' | 'CUT_IN' | 'CUT_OUT'

/** Liste d'attente (PJA-55) : place offerte à confirmer, promotion directe, offre expirée. */
export function waitlistMail(
  to: string,
  r: {
    tournament: string
    event: string
    kind: WaitlistKind
    expiresAt: Date | null
    url: string | null
  },
  locale: Locale,
): MailContent {
  const t = mailText(locale)
  const event = translateLabel(locale, r.event)
  const offered = r.kind === 'OFFER' || r.kind === 'PAY'
  const line = t(`mail.wait.line.${r.kind}`, { date: r.expiresAt ? t.longDate(r.expiresAt) : '' })
  const action =
    r.kind === 'OFFER' ? 'mail.wait.confirm' : r.kind === 'PAY' ? 'mail.wait.pay' : 'mail.manage'
  const subject = offered
    ? 'mail.wait.subject.spot'
    : r.kind === 'CUT_IN' || r.kind === 'CUT_OUT'
      ? 'mail.wait.subject.cut'
      : 'mail.wait.subject.list'
  return {
    to,
    subject: `${t(subject)} · ${r.tournament} · ${event}`,
    text: `${r.tournament} (${event}) : ${line}${r.url ? `\n\n${r.url}` : ''}`,
    html: mailPage({
      lang: locale,
      title: t(`mail.wait.title.${r.kind}`),
      context: r.tournament,
      preheader: line,
      body: `${p(`${b(r.tournament)}, ${esc(event)}`)}
${p(esc(line))}
${r.expiresAt && offered ? deadline(t, r.expiresAt, r.kind === 'PAY' ? 'mail.deadline.pay' : 'mail.deadline.confirm') : ''}
${r.url && r.kind !== 'EXPIRED' ? button(r.url, t(action)) : ''}`,
      footer: t('mail.playerFooter'),
    }),
  }
}

/** Décision du JAP sur une inscription « à valider » (PJA-54), avec son message éventuel. */
export function decisionMail(
  to: string,
  r: {
    tournament: string
    event: string
    players: string[]
    status: string
    waitlistRank: number | null
    message: string
  },
  locale: Locale,
): MailContent {
  const t = mailText(locale)
  const state = stateOf(t, r.status, r.waitlistRank)
  const event = translateLabel(locale, r.event)
  const pair = r.players.join(' / ')
  const message = r.message ? `\n\n${t('mail.decision.message', { message: r.message })}` : ''
  return {
    to,
    subject: t('mail.reg.subject', { tournament: r.tournament, event }),
    text: `${t('mail.reg.line', { tournament: r.tournament, event, state })}\n${t('mail.pairLine', { pair })}${message}`,
    html: mailPage({
      lang: locale,
      title: t('mail.decision.title'),
      context: r.tournament,
      preheader: t('mail.decision.preheader', { state }),
      body: `${p(`${b(r.tournament)}, ${esc(event)}<br>${esc(t('mail.pair'))} ${b(pair)}`)}
${board(boardOf(t, r.status, r.waitlistRank), nextOf(t, r.status), { tone: r.status === 'WITHDRAWN' ? 'alerte' : undefined })}
${r.message ? quote(r.message, t('mail.decision.referee')) : ''}`,
      footer: t('mail.playerFooter'),
    }),
  }
}

/** Inscription « à valider » : le JAP est prévenu avec les motifs (PJA-54). */
export function pendingMail(
  to: string[],
  r: { tournament: string; event: string; players: string[]; reasons: string[]; url: string },
): MailContent {
  const pair = r.players.join(' / ')
  return {
    to: to.join(', '),
    subject: `À valider · ${r.tournament} · ${r.event}`,
    text: `Inscription en ligne à valider : ${pair}\n${r.reasons.map((x) => `- ${x}`).join('\n')}\n\n${r.url}`,
    html: mailPage({
      title: 'Inscription à valider',
      context: r.tournament,
      preheader: `${pair} (${r.event}) attend ta décision.`,
      body: `${p(`La paire ${b(pair)} s’est inscrite en ligne en ${b(r.event)}. L’inscription attend ta décision :`)}
${list(r.reasons)}
${button(r.url, 'Ouvrir l’épreuve')}`,
      footer: 'Tu reçois cet e-mail parce que tu es juge-arbitre de ce tournoi.',
    }),
  }
}

/** Confirmation d'inscription en ligne, avec le lien de gestion (modifier, se désister). */
export function registrationMail(
  to: string,
  r: {
    tournament: string
    event: string
    players: string[]
    status: string
    waitlistRank: number | null
    url: string
    /** Épreuve payante : place tenue jusqu'à cette date (PJA-56). */
    payBefore?: Date | null
  },
  locale: Locale,
): MailContent {
  const t = mailText(locale)
  const event = translateLabel(locale, r.event)
  const plain = stateOf(t, r.status, r.waitlistRank)
  const state = r.payBefore ? t('mail.state.held', { date: t.longDate(r.payBefore) }) : plain
  const pair = r.players.join(' / ')
  return {
    to,
    subject: t('mail.reg.subject', { tournament: r.tournament, event }),
    text: `${t('mail.reg.line', { tournament: r.tournament, event, state })}\n${t('mail.pairLine', { pair })}\n\n${t('mail.reg.linkText')}\n${r.url}`,
    html: mailPage({
      lang: locale,
      title: t('mail.reg.title'),
      context: r.tournament,
      preheader: t('mail.reg.preheader', {
        event,
        state: r.payBefore ? t('mail.state.heldShort') : plain,
      }),
      body: `${p(`${b(r.tournament)}, ${esc(event)}<br>${esc(t('mail.pair'))} ${b(pair)}`)}
${r.payBefore ? deadline(t, r.payBefore, 'mail.deadline.pay') : board(boardOf(t, r.status, r.waitlistRank), nextOf(t, r.status))}
${r.payBefore ? p(esc(t('mail.reg.payWarning'))) : ''}
${button(r.url, t('mail.manage'))}
${note(esc(t('mail.reg.linkNote')))}`,
      footer: t('mail.playerFooter'),
    }),
  }
}

/**
 * PAY : inscription faite par le partenaire, chacun paie sa part. PAIRED : le JA a formé la paire avec
 * deux joueurs inscrits seuls. PARTNER_PAID : il reste ta part pour confirmer la place. REMINDER : délai
 * passé sans la part du partenaire, le joueur qui a payé peut régler le reste.
 */
type ShareKind = 'PAY' | 'PAIRED' | 'PARTNER_PAID' | 'REMINDER'

/** Lien de paiement d'une part (paiement par joueur) ou relance pour payer le reste. */
export function shareMail(
  to: string,
  r: {
    kind: ShareKind
    tournament: string
    event: string
    players: string[]
    /** Montant à régler par ce lien (part du joueur, ou le reste de la paire pour une relance). */
    amountCents: number | null
    payBefore: Date | null
    status: string
    url: string
  },
  locale: Locale,
): MailContent {
  const t = mailText(locale)
  const event = translateLabel(locale, r.event)
  const line = t(`mail.share.line.${r.kind}`)
  const pair = r.players.join(' / ')
  const due =
    r.amountCents && r.payBefore
      ? { amount: formatMoney(locale, r.amountCents, { cents: true }), before: r.payBefore }
      : null
  const title = r.kind === 'PAIRED' ? t('mail.share.paired') : t('mail.share.pay')
  const reminder = r.kind === 'REMINDER'
  return {
    to,
    subject: `${reminder ? t('mail.share.subject.REMINDER') : title} · ${r.tournament} · ${event}`,
    text: `${r.tournament} (${event}) : ${line}\n${t('mail.pairLine', { pair })}${due ? `\n${t('mail.share.due', { amount: due.amount, date: t.longDate(due.before) })}` : ''}\n\n${r.url}`,
    html: mailPage({
      lang: locale,
      title: reminder ? t('mail.share.title.REMINDER') : title,
      context: r.tournament,
      preheader: line,
      body: `${p(`${b(r.tournament)}, ${esc(event)}<br>${esc(t('mail.pair'))} ${b(pair)}`)}
${p(esc(line))}
${due ? deadline(t, due.before, 'mail.deadline.amount', due.amount) : board(boardOf(t, r.status, null), nextOf(t, r.status))}
${due ? p(esc(t('mail.share.both'))) : ''}
${button(r.url, t(due ? (reminder ? 'mail.share.payRest' : 'mail.share.payMine') : 'mail.share.view'))}`,
      footer: t('mail.playerFooter'),
    }),
  }
}
