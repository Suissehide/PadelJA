import type { MailContent } from '../mail/mail.service'

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** Demande de restauration envoyée par un adjoint à l'admin qui a supprimé le tournoi. */
export function restoreRequestMail(
  to: string,
  tournament: string,
  from: string,
  message: string,
  url: string,
): MailContent {
  const quote = message ? `\n\nSon message : « ${message} »` : ''
  return {
    to,
    subject: `Restaurer le tournoi ${tournament} ?`,
    text: `${from} demande la restauration du tournoi ${tournament}, supprimé sur Padel JA.${quote}\n\nRestaurer depuis la corbeille du club :\n${url}`,
    html: `<div style="font-family:'IBM Plex Mono',monospace;background:#F2EFE8;padding:32px;color:#111">
<p style="font:400 32px/1 Anton,Impact,sans-serif;text-transform:uppercase;margin:0 0 16px;border-bottom:4px solid #111;padding-bottom:12px">Padel JA</p>
<p><b>${esc(from)}</b> demande la restauration du tournoi <b>${esc(tournament)}</b>, supprimé.</p>
${message ? `<p style="background:#fff;border:1.5px solid #111;padding:14px">${esc(message)}</p>` : ''}
<p><a href="${url}" style="display:inline-block;background:#111;color:#fff;padding:16px 22px;text-decoration:none;font:400 20px/1 Anton,Impact,sans-serif;text-transform:uppercase">Ouvrir la corbeille →</a></p>
</div>`,
  }
}
