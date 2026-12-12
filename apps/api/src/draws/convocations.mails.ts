import { mailKit } from '@padelja/shared'
import type { MailContent } from '../mail/mail.service'

const { b, board, button, esc, mailPage, note, p, rows } = mailKit

const paris = (d: Date, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', ...o }).format(d)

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
): MailContent {
  const at = new Date(c.scheduledAt)
  const hour = paris(at, { hour: '2-digit', minute: '2-digit' }).replace(':', 'h')
  const day = paris(at, { weekday: 'long', day: 'numeric', month: 'long' })
  const dayCap = day.charAt(0).toUpperCase() + day.slice(1)
  return {
    to,
    subject: `Convocation ${c.tournament} : ${c.label}`,
    text: c.text,
    html: mailPage({
      title: 'Convocation',
      context: c.tournament,
      preheader: `${dayCap} à ${hour}${c.court ? `, ${c.court}` : ''}.`,
      body: `${p(`Ta paire est attendue pour son match en ${b(c.eventLabel)}.`)}
${board(hour, c.court ? `${dayCap}, ${c.court}` : dayCap)}
${rows([['Match', c.label], ...(c.opponent ? [['Contre', c.opponent] as [string, string]] : [])])}
${button(c.url, 'Confirmer ma présence')}
${note('La page de ta convocation suit les changements d’horaire en direct. Ouvre-la le jour J avant de partir.')}`,
      footer: `Tu reçois cette convocation parce que ta paire est inscrite au tournoi ${esc(c.tournament)}.`,
    }),
  }
}
