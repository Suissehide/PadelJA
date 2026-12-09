import type { MailContent } from '../mail/mail.service'

const ROLE_LABEL = { ADMIN: 'administrateur', JAP: 'juge-arbitre', ASSISTANT: 'adjoint' } as const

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
    html: `<div style="font-family:'IBM Plex Mono',monospace;background:#F2EFE8;padding:32px;color:#111">
<p style="font:400 32px/1 Anton,Impact,sans-serif;text-transform:uppercase;margin:0 0 16px;border-bottom:4px solid #111;padding-bottom:12px">Padel JA</p>
<p>Tu es invité comme <b>${label}</b> du club <b>${clubName}</b>.</p>
<p><a href="${url}" style="display:inline-block;background:#111;color:#fff;padding:16px 22px;text-decoration:none;font:400 20px/1 Anton,Impact,sans-serif;text-transform:uppercase">Rejoindre le club →</a></p>
<p style="color:#555;font-size:12px">Lien valable 7 jours. Connecte-toi avec cette adresse : ${to}.</p>
</div>`,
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
    html: `<div style="font-family:'IBM Plex Mono',monospace;background:#F2EFE8;padding:32px;color:#111">
<p style="font:400 32px/1 Anton,Impact,sans-serif;text-transform:uppercase;margin:0 0 16px;border-bottom:4px solid #111;padding-bottom:12px">Padel JA</p>
<p>Tu es invité comme <b>arbitre adjoint</b> du tournoi <b>${tournament}</b> (${clubName}) : lancer les matchs et saisir les scores.</p>
<p><a href="${url}" style="display:inline-block;background:#111;color:#fff;padding:16px 22px;text-decoration:none;font:400 20px/1 Anton,Impact,sans-serif;text-transform:uppercase">Rejoindre le tournoi →</a></p>
<p style="color:#555;font-size:12px">Lien valable 7 jours. Connecte-toi avec cette adresse : ${to}.</p>
</div>`,
  }
}
