import { type Locale, mailKit } from '@padelja/shared'
import { mailText } from '../mail/mail.i18n'
import type { MailContent } from '../mail/mail.service'

const { board, button, esc, mailPage, note, p } = mailKit

export const MAGIC_LINK_EXPIRES_SEC = 15 * 60

/** « 482 913 » : deux groupes de trois chiffres, plus faciles à recopier. */
const grouped = (code: string) => code.replace(/^(\d{3})(\d{3})$/, '$1 $2')

/**
 * E-mail de connexion : un bouton (lien magique) et le même accès en code à 6 chiffres, à taper sur
 * l'écran de connexion quand le lien s'ouvre ailleurs (autre navigateur, autre appareil).
 * Valables 15 minutes, une seule fois.
 */
export function magicLinkMail(to: string, url: string, code: string, locale: Locale): MailContent {
  const t = mailText(locale)
  return {
    to,
    subject: t('mail.login.subject', { code }),
    text: `${t('mail.login.text')}\n${url}\n\n${t('mail.login.orCode', { code })}\n\n${t('mail.login.ignore')}`,
    html: mailPage({
      lang: locale,
      title: t('mail.login.title'),
      preheader: t('mail.login.preheader', { code: grouped(code) }),
      body: `${p(esc(t('mail.login.body')))}
${button(url, t('mail.login.button'))}
${p(esc(t('mail.login.otherDevice')))}
${board(grouped(code), t('mail.login.valid'), { spaced: true })}`,
      footer: t('mail.login.footer'),
    }),
  }
}

/** Code renvoyé seul, depuis l'écran de connexion (« Renvoyer un code »). */
export function signInCodeMail(to: string, code: string, locale: Locale): MailContent {
  const t = mailText(locale)
  return {
    to,
    subject: t('mail.login.subject', { code }),
    text: `${t('mail.code.text', { code })}\n\n${t('mail.login.ignore')}`,
    html: mailPage({
      lang: locale,
      title: t('mail.code.title'),
      preheader: t('mail.code.preheader', { code: grouped(code) }),
      body: `${p(esc(t('mail.code.body')))}
${board(grouped(code), t('mail.code.once'), { spaced: true })}
${note(esc(t('mail.code.secret')))}`,
      footer: t('mail.login.footer'),
    }),
  }
}
