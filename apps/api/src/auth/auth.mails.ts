import type { MailContent } from '../mail/mail.service'

export const MAGIC_LINK_EXPIRES_SEC = 15 * 60

const FOOTER = `<p style="color:#555;font-size:12px">Si tu n'as rien demandé, ignore cet e-mail.</p>`

/** Code à 6 chiffres en gros, espacé pour se lire d'un coup d'œil (et se recopier sans erreur). */
function codeBlock(code: string) {
  return `<p style="display:inline-block;background:#fff;border:2px solid #111;padding:14px 20px;margin:0;font:700 32px/1 'IBM Plex Mono',monospace;letter-spacing:10px">${code}</p>`
}

function frame(body: string) {
  return `<div style="font-family:'IBM Plex Mono',monospace;background:#F2EFE8;padding:32px;color:#111">
<p style="font:400 32px/1 Anton,Impact,sans-serif;text-transform:uppercase;margin:0 0 16px;border-bottom:4px solid #111;padding-bottom:12px">Padel JA</p>
${body}
${FOOTER}
</div>`
}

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
    html: frame(`<p>Pour te connecter, ouvre ce lien. Il est valable 15 minutes et ne sert qu'une fois.</p>
<p><a href="${url}" style="display:inline-block;background:#111;color:#fff;padding:16px 22px;text-decoration:none;font:400 20px/1 Anton,Impact,sans-serif;text-transform:uppercase">Me connecter →</a></p>
<p style="margin-top:24px">Ou tape ce code sur l'écran de connexion :</p>
${codeBlock(code)}`),
  }
}

/** Code renvoyé seul, depuis l'écran de connexion (« Renvoyer un code »). */
export function signInCodeMail(to: string, code: string): MailContent {
  return {
    to,
    subject: `${code} : ton code de connexion Padel JA`,
    text: `Ton code de connexion Padel JA (valable 15 minutes, une seule fois) : ${code}\n\nSi tu n'as rien demandé, ignore cet e-mail.`,
    html: frame(`<p>Tape ce code sur l'écran de connexion. Il est valable 15 minutes et ne sert qu'une fois.</p>
${codeBlock(code)}`),
  }
}
