import { type Locale, mailKit, translateLabel } from '@padelja/shared'
import { mailText } from '../mail/mail.i18n'
import type { MailContent } from '../mail/mail.service'

const { board, button, esc, mailPage, note, p, rows } = mailKit

/**
 * Convocation par e-mail : l'heure au panneau, comme sur la page de la paire et l'écran du club.
 * `text` est la version texte déjà composée par convocationText (partagée avec WhatsApp).
 */
export function convocationMail(
  to: string,
  c: {
    tournament: string
    eventLabel: string
    label: string
    scheduledAt: string | Date
    court: string | null
    opponent: string | null
    url: string
    text: string
  },
  locale: Locale,
): MailContent {
  const t = mailText(locale)
  const match = translateLabel(locale, c.label)
  const court = c.court && translateLabel(locale, c.court)
  const hour = t.hour(c.scheduledAt)
  const day = t.date(c.scheduledAt, { weekday: 'long', day: 'numeric', month: 'long' })
  const dayCap = day.charAt(0).toUpperCase() + day.slice(1)
  return {
    to,
    subject: t('mail.convocation.subject', { tournament: c.tournament, match }),
    text: c.text,
    html: mailPage({
      lang: locale,
      title: t('mail.convocation.title'),
      context: c.tournament,
      preheader: `${t('mail.convocation.at', { day: dayCap, hour })}${court ? `, ${court}` : ''}.`,
      body: `${p(esc(t('mail.convocation.body', { event: translateLabel(locale, c.eventLabel) })))}
${board(hour, court ? `${dayCap}, ${court}` : dayCap)}
${rows([[t('mail.convocation.match'), match], ...(c.opponent ? [[t('mail.convocation.against'), c.opponent] as [string, string]] : [])])}
${button(c.url, t('mail.convocation.confirm'))}
${note(esc(t('mail.convocation.note')))}`,
      footer: esc(t('mail.convocation.footer', { tournament: c.tournament })),
    }),
  }
}
