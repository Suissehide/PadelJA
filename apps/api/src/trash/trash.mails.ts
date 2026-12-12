import { mailKit, TRASH_DAYS } from '@padelja/shared'
import type { MailContent } from '../mail/mail.service'

const { b, button, mailPage, p, quote } = mailKit

/** Demande de restauration envoyée par un adjoint à l'admin qui a supprimé le tournoi. */
export function restoreRequestMail(
  to: string,
  tournament: string,
  from: string,
  message: string,
  url: string,
): MailContent {
  const said = message ? `\n\nSon message : « ${message} »` : ''
  return {
    to,
    subject: `Restaurer le tournoi ${tournament} ?`,
    text: `${from} demande la restauration du tournoi ${tournament}, supprimé sur Padel JA.${said}\n\nRestaurer depuis la corbeille du club :\n${url}`,
    html: mailPage({
      title: 'Restaurer ce tournoi ?',
      context: tournament,
      preheader: `${from} demande la restauration de ${tournament}.`,
      body: `${p(`${b(from)} demande la restauration du tournoi ${b(tournament)}, que tu as supprimé.`)}
${message ? quote(message, from) : ''}
${button(url, 'Ouvrir la corbeille')}`,
      footer: `Tu reçois cet e-mail parce que tu as supprimé ce tournoi. Il reste restaurable depuis la corbeille du club pendant ${TRASH_DAYS} jours après sa suppression.`,
    }),
  }
}
