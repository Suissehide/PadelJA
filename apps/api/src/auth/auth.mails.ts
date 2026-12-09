import type { MailContent } from '../mail/mail.service'

export const MAGIC_LINK_EXPIRES_SEC = 15 * 60

/** E-mail du lien magique : un seul bouton, valable 15 minutes, une seule fois. */
export function magicLinkMail(to: string, url: string): MailContent {
  return {
    to,
    subject: 'Ton lien de connexion Padel JA',
    text: `Pour te connecter à Padel JA, ouvre ce lien (valable 15 minutes, une seule fois) :\n${url}\n\nSi tu n'as rien demandé, ignore cet e-mail.`,
    html: `<div style="font-family:'IBM Plex Mono',monospace;background:#F2EFE8;padding:32px;color:#111">
<p style="font:400 32px/1 Anton,Impact,sans-serif;text-transform:uppercase;margin:0 0 16px;border-bottom:4px solid #111;padding-bottom:12px">Padel JA</p>
<p>Pour te connecter, ouvre ce lien. Il est valable 15 minutes et ne sert qu'une fois.</p>
<p><a href="${url}" style="display:inline-block;background:#111;color:#fff;padding:16px 22px;text-decoration:none;font:400 20px/1 Anton,Impact,sans-serif;text-transform:uppercase">Me connecter →</a></p>
<p style="color:#555;font-size:12px">Si tu n'as rien demandé, ignore cet e-mail.</p>
</div>`,
  }
}
