import type { MailContent } from '../mail/mail.service'

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c)

/** Confirmation d'inscription en ligne, avec le lien de gestion (modifier, se désister). */
export function registrationMail(
  to: string,
  r: {
    tournament: string
    event: string
    players: string[]
    status: string
    waitlistRank: number | null
    url: string
  },
): MailContent {
  const state =
    r.status === 'WAITLIST'
      ? `en liste d'attente (n° ${r.waitlistRank ?? '?'}) : tu seras prévenu si une place se libère`
      : 'enregistrée'
  const pair = r.players.join(' / ')
  return {
    to,
    subject: `Inscription ${r.tournament} · ${r.event}`,
    text: `Ton inscription au tournoi ${r.tournament} (${r.event}) est ${state}.\nPaire : ${pair}\n\nModifier ton contact ou te désister :\n${r.url}`,
    html: `<div style="font-family:'IBM Plex Mono',monospace;background:#F2EFE8;padding:32px;color:#111">
<p style="font:400 32px/1 Anton,Impact,sans-serif;text-transform:uppercase;margin:0 0 16px;border-bottom:4px solid #111;padding-bottom:12px">Padel JA</p>
<p>Ton inscription au tournoi <b>${esc(r.tournament)}</b> (${esc(r.event)}) est <b>${esc(state)}</b>.</p>
<p>Paire : ${esc(pair)}</p>
<p><a href="${r.url}" style="display:inline-block;background:#111;color:#fff;padding:16px 22px;text-decoration:none;font:400 20px/1 Anton,Impact,sans-serif;text-transform:uppercase">Gérer mon inscription →</a></p>
<p style="color:#555;font-size:12px">Ce lien permet de modifier ton contact ou de te désister, sans compte. Ne le partage pas.</p>
</div>`,
  }
}
