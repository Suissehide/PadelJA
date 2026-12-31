import {
  type Locale,
  type MessageContent,
  mailKit,
  messageText,
  messageTitle,
} from '@padelja/shared'
import { mailText } from '../mail/mail.i18n'
import type { MailContent } from '../mail/mail.service'

const { board, button, esc, mailPage, p } = mailKit

/** Message du JA par e-mail : le retard au panneau, le texte dessous, lien vers la page publique. */
export function tournamentMessageMail(
  to: string,
  m: MessageContent & { tournament: string; url: string | null },
  locale: Locale,
): MailContent {
  const t = mailText(locale)
  const title = messageTitle(m.kind, locale)
  const text = messageText(m, locale)
  return {
    to,
    subject: `${title} · ${m.tournament}`,
    text: [m.tournament, text, m.url && t('message.link', { url: m.url })]
      .filter(Boolean)
      .join('\n\n'),
    html: mailPage({
      lang: locale,
      title,
      context: m.tournament,
      preheader: text,
      body: [
        m.kind === 'DELAY' ? board(`+${m.minutes} min`, undefined, { tone: 'alerte' }) : '',
        p(esc(text).replace(/\n/g, '<br>')),
        m.url ? button(m.url, t('message.cta')) : '',
      ].join('\n'),
      footer: esc(t('message.footer', { tournament: m.tournament })),
    }),
  }
}
