import { mailKit } from '@padelja/shared'
import type { MailContent } from '../mail/mail.service'

const { b, button, esc, mailPage, note, p } = mailKit

const ROLE_LABEL = { ADMIN: 'administrateur', JAP: 'juge-arbitre', ASSISTANT: 'adjoint' } as const

const accept = (to: string) =>
  note(`Lien valable 7 jours. Connecte-toi avec cette adresse : ${esc(to)}.`)

/** Invitation à rejoindre un club : un bouton, valable 7 jours. */
export function invitationMail(
  to: string,
  clubName: string,
  role: keyof typeof ROLE_LABEL,
  url: string,
): MailContent {
  const label = ROLE_LABEL[role]
  return {
    to,
    subject: `Invitation : ${clubName} sur Padel JA`,
    text: `Tu es invité comme ${label} du club ${clubName} sur Padel JA.\nPour accepter, ouvre ce lien (valable 7 jours) :\n${url}\n\nConnecte-toi avec cette adresse e-mail (${to}).`,
    html: mailPage({
      title: `Rejoins ${clubName}`,
      context: clubName,
      preheader: `Tu es invité comme ${label} du club.`,
      body: `${p(`Tu es invité comme ${b(label)} du club ${b(clubName)} sur Padel JA.`)}
${button(url, 'Rejoindre le club')}
${accept(to)}`,
      footer: `Un membre de ${esc(clubName)} t’a invité. Si tu ne t’y attendais pas, ignore cet e-mail : rien ne change sans ton accord.`,
    }),
  }
}

export function refereeInvitationMail(
  to: string,
  tournament: string,
  clubName: string,
  url: string,
): MailContent {
  return {
    to,
    subject: `Arbitre adjoint : ${tournament}`,
    text: `Tu es invité comme arbitre adjoint du tournoi ${tournament} (${clubName}) sur Padel JA : lancer les matchs et saisir les scores.\nPour accepter, ouvre ce lien (valable 7 jours) :\n${url}\n\nConnecte-toi avec cette adresse e-mail (${to}).`,
    html: mailPage({
      title: 'Arbitre adjoint',
      context: clubName,
      preheader: `${tournament} : lancer les matchs et saisir les scores.`,
      body: `${p(`Tu es invité comme ${b('arbitre adjoint')} du tournoi ${b(tournament)}. Tu pourras lancer les matchs et saisir les scores.`)}
${button(url, 'Rejoindre le tournoi')}
${accept(to)}`,
      footer: `Le juge-arbitre de ${esc(clubName)} t’a invité. Si tu ne t’y attendais pas, ignore cet e-mail.`,
    }),
  }
}
