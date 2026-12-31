import { type Locale, mailKit, translate, translateLabel } from '@padelja/shared'
import { mailText } from '../mail/mail.i18n'
import type { MailContent } from '../mail/mail.service'

const { b, board, button, esc, mailPage, p, quote } = mailKit

export type NoticeKind = 'CANCELLED' | 'EVENT_CANCELLED' | 'POSTPONED' | 'PARTNER_OUT'
type Notice = {
  kind: NoticeKind
  tournament: string
  club: string
  event: string
  players: string[]
  reason: string | null
  /** Date d'avant le report. */
  from: Date | null
  startsOn: Date
  endsOn: Date
  paid: { online: boolean; onSite: boolean }
  /** Lien du joueur (report) ou page publique du tournoi. */
  url: string
}

const DAY = { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' } as const

/** Annulation, report ou départ du partenaire : ce qui change, ce que devient l'argent, quoi faire. */
export function noticeMail(to: string, r: Notice, locale: Locale): MailContent {
  const t = mailText(locale)
  const event = translateLabel(locale, r.event)
  const day = (d: Date) => t.date(d, DAY)
  const vars = {
    tournament: r.tournament,
    club: r.club,
    event,
    from: r.from ? day(r.from) : '',
    to: day(r.startsOn),
  }
  const line = t(`mail.notice.line.${r.kind}`, vars)
  const next = [
    r.kind === 'POSTPONED' ? t('mail.notice.answer') : '',
    r.kind === 'POSTPONED' && (r.paid.online || r.paid.onSite) ? t('mail.notice.kept') : '',
    r.kind !== 'POSTPONED' && r.paid.online ? t('mail.notice.online') : '',
    r.kind !== 'POSTPONED' && r.paid.onSite ? t('mail.notice.onSite', vars) : '',
  ].filter(Boolean)
  const pair = r.players.join(' / ')
  const action = t(r.kind === 'POSTPONED' ? 'mail.notice.reply' : 'mail.notice.page')
  const label = t(`mail.notice.title.${r.kind}`)
  return {
    to,
    subject: `${label} · ${r.tournament}`,
    text: [
      line,
      r.reason ? t('mail.refund.reasonLine', { reason: r.reason }) : '',
      t('mail.pairLine', { pair }),
      ...next,
      `${action} : ${r.url}`,
    ]
      .filter(Boolean)
      .join('\n'),
    html: mailPage({
      lang: locale,
      title: label,
      context: r.tournament,
      preheader: line,
      body: `${p(`${b(r.tournament)}, ${esc(event)}<br>${esc(t('mail.pair'))} ${b(pair)}`)}
${r.kind === 'POSTPONED' ? board(t.date(r.startsOn, { day: 'numeric', month: 'short', timeZone: 'UTC' }), t('mail.notice.newDate', vars)) : ''}
${p(esc(line))}
${r.reason ? quote(r.reason, t('mail.refund.reason')) : ''}
${next.map((x) => p(esc(x))).join('\n')}
${button(r.url, action)}`,
      footer: t('mail.playerFooter'),
    }),
  }
}

/** Même message en 160 caractères : le nom du tournoi est raccourci pour garder le lien entier. */
export function noticeSms(
  r: Pick<Notice, 'kind' | 'tournament' | 'startsOn' | 'url' | 'event'>,
  locale: Locale,
) {
  const text = (tournament: string) =>
    translate(locale, r.kind === 'POSTPONED' ? 'sms.postponed' : 'sms.cancelled', {
      tournament,
      date: mailText(locale).date(r.startsOn, {
        day: '2-digit',
        month: '2-digit',
        timeZone: 'UTC',
      }),
      url: r.url,
    })
  const name =
    r.kind === 'EVENT_CANCELLED'
      ? `${r.tournament} ${translateLabel(locale, r.event)}`
      : r.tournament
  return text(name.slice(0, Math.max(0, 160 - text('').length)).trim())
}
