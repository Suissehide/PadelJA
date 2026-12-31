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

/** Reprise d'un club provisoire (PJA-134) : le JA propose au club de récupérer ses tournois. */
export function handoverMail(
  to: string,
  clubName: string,
  referee: string,
  tournaments: number,
  url: string,
): MailContent {
  const what = tournaments > 1 ? `${tournaments} tournois` : 'un tournoi'
  const intro = tournaments
    ? `${referee} a géré ${what} de ${clubName} sur Padel JA.`
    : `${referee} prépare les tournois de ${clubName} sur Padel JA.`
  return {
    to,
    subject: `${clubName} : récupère tes tournois sur Padel JA`,
    text: `${intro}\nTu peux reprendre le club à ton nom : tournois, résultats et pistes te suivent.\nPour le reprendre, ouvre ce lien (valable 7 jours) :\n${url}\n\nConnecte-toi avec cette adresse e-mail (${to}).`,
    html: mailPage({
      title: 'Récupère tes tournois',
      context: clubName,
      preheader: intro,
      body: `${p(esc(intro))}
${p('Tu peux reprendre le club à ton nom : tournois, résultats et pistes te suivent.')}
${button(url, 'Reprendre le club')}
${accept(to)}`,
      footer: `Si tu ne gères pas ${esc(clubName)}, ignore cet e-mail : rien ne change sans ton accord.`,
    }),
  }
}

/** Un club du même nom vient de se créer : le JA qui en tient un provisoire peut le lui transmettre. */
export function clubArrivedMail(to: string, clubName: string, url: string): MailContent {
  return {
    to,
    subject: `${clubName} est arrivé sur Padel JA`,
    text: `Un club nommé ${clubName} vient de se créer sur Padel JA. Tu tiens un club provisoire du même nom.\nSi c'est bien lui, envoie-lui le lien de reprise depuis la page Club : il récupère ses tournois passés.\n${url}\n\nVérifie son adresse e-mail avant : le lien donne accès aux données des joueurs.`,
    html: mailPage({
      title: 'Le club est arrivé',
      context: clubName,
      preheader: 'Tu peux lui transmettre ses tournois.',
      body: `${p(`Un club nommé ${b(clubName)} vient de se créer sur Padel JA. Tu tiens un club provisoire du même nom.`)}
${p('Si c’est bien lui, envoie-lui le lien de reprise depuis la page Club : il récupère ses tournois passés.')}
${button(url, 'Transmettre le club')}
${note('Vérifie son adresse e-mail avant : le lien donne accès aux données des joueurs.')}`,
      footer: 'Rien n’est transmis sans ton accord.',
    }),
  }
}

/** Le club a accepté la reprise : le JA garde l'accès à ses tournois. */
export function clubTakenOverMail(to: string, clubName: string, url: string): MailContent {
  return {
    to,
    subject: `${clubName} a repris ses tournois`,
    text: `${clubName} gère maintenant son club sur Padel JA. Tu restes juge-arbitre de tes tournois.\n${url}`,
    html: mailPage({
      title: 'Club transmis',
      context: clubName,
      preheader: 'Tu restes juge-arbitre de tes tournois.',
      body: `${p(`${b(clubName)} gère maintenant son club sur Padel JA. Tu restes juge-arbitre de tes tournois.`)}
${button(url, 'Voir mes tournois')}`,
      footer: 'Tu reçois cet e-mail parce que tu tenais ce club sur Padel JA.',
    }),
  }
}
