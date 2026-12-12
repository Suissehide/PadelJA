import { mailKit } from '@padelja/shared'
import type { MailContent } from '../mail/mail.service'

const { board, button, mailPage, note, p } = mailKit

export const MAGIC_LINK_EXPIRES_SEC = 15 * 60

const FOOTER =
  "Tu reçois cet e-mail parce qu'une connexion à Padel JA a été demandée avec cette adresse. Si ce n'est pas toi, ignore-le : personne ne pourra se connecter sans ce lien ou ce code."

/** « 482 913 » : deux groupes de trois chiffres, plus faciles à recopier. */
const grouped = (code: string) => code.replace(/^(\d{3})(\d{3})$/, '$1 $2')

/**
 * E-mail de connexion : un bouton (lien magique) et le même accès en code à 6 chiffres, à taper sur
 * l'écran de connexion quand le lien s'ouvre ailleurs (autre navigateur, autre appareil).
 * Valables 15 minutes, une seule fois.
 */
export function magicLinkMail(to: string, url: string, code: string): MailContent {
  return {
    to,
    subject: `${code} : ton code de connexion Padel JA`,
    text: `Pour te connecter à Padel JA, ouvre ce lien (valable 15 minutes, une seule fois) :\n${url}\n\nOu tape ce code sur l'écran de connexion : ${code}\n\nSi tu n'as rien demandé, ignore cet e-mail.`,
    html: mailPage({
      title: 'Connexion',
      preheader: `Ton code : ${grouped(code)}. Valable 15 minutes.`,
      body: `${p('Ouvre ce lien pour te connecter. Il est valable 15 minutes et ne sert qu’une fois.')}
${button(url, 'Me connecter')}
${p('Le lien s’ouvre sur un autre appareil ? Tape plutôt ce code sur l’écran de connexion :')}
${board(grouped(code), 'Valable 15 minutes', { spaced: true })}`,
      footer: FOOTER,
    }),
  }
}

/** Code renvoyé seul, depuis l'écran de connexion (« Renvoyer un code »). */
export function signInCodeMail(to: string, code: string): MailContent {
  return {
    to,
    subject: `${code} : ton code de connexion Padel JA`,
    text: `Ton code de connexion Padel JA (valable 15 minutes, une seule fois) : ${code}\n\nSi tu n'as rien demandé, ignore cet e-mail.`,
    html: mailPage({
      title: 'Ton code de connexion',
      preheader: `${grouped(code)}, valable 15 minutes.`,
      body: `${p('Tape ce code sur l’écran de connexion.')}
${board(grouped(code), 'Valable 15 minutes, une seule fois', { spaced: true })}
${note('Ne le communique à personne : l’équipe Padel JA ne te le demandera jamais.')}`,
      footer: FOOTER,
    }),
  }
}
