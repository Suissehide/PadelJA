import type { MailContent } from '../mail/mail.service'

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c)

const stateOf = (status: string, rank: number | null) =>
  status === 'WAITLIST'
    ? `en liste d'attente (n° ${rank ?? '?'}) : tu seras prévenu si une place se libère`
    : status === 'PENDING_VALIDATION'
      ? 'en attente de validation par le juge-arbitre'
      : status === 'WITHDRAWN'
        ? 'refusée par le juge-arbitre'
        : 'enregistrée'

const frame = (
  body: string,
) => `<div style="font-family:'IBM Plex Mono',monospace;background:#F2EFE8;padding:32px;color:#111">
<p style="font:400 32px/1 Anton,Impact,sans-serif;text-transform:uppercase;margin:0 0 16px;border-bottom:4px solid #111;padding-bottom:12px">Padel JA</p>
${body}
</div>`

const GENDER = { MEN: 'Messieurs', WOMEN: 'Dames', MIXED: 'Mixte' } as const
/** « P100 Messieurs » */
export const eventLabel = (e: { category: string; gender: keyof typeof GENDER }) =>
  `${e.category} ${GENDER[e.gender]}`

const WAITLIST_TEXT = {
  OFFER: (until: string) =>
    `Une place s'est libérée pour ta paire. Confirme-la avant le ${until}, sinon elle passe à la paire suivante.`,
  PROMOTED: () => 'Une place s’est libérée : ta paire passe titulaire.',
  PAY: (until: string) =>
    `Une place est réservée pour ta paire : règle l'inscription avant le ${until}, sinon elle passe à la paire suivante.`,
  EXPIRED: () => 'La place offerte n’a pas été confirmée à temps : elle passe à la paire suivante.',
  CUT_IN: () => 'Le cut est passé : ta paire est retenue dans le tableau.',
  CUT_OUT: () =>
    'Le cut est passé : ta paire est en liste d’attente, au poids. Tu seras prévenu si une place se libère.',
}

/** Liste d'attente (PJA-55) : place offerte à confirmer, promotion directe, offre expirée. */
export function waitlistMail(
  to: string,
  r: {
    tournament: string
    event: string
    kind: keyof typeof WAITLIST_TEXT
    expiresAt: Date | null
    url: string | null
  },
): MailContent {
  const until =
    r.expiresAt?.toLocaleString('fr-FR', {
      timeZone: 'Europe/Paris',
      dateStyle: 'full',
      timeStyle: 'short',
    }) ?? ''
  const line = WAITLIST_TEXT[r.kind](until)
  const action =
    r.kind === 'OFFER'
      ? 'Confirmer ma place →'
      : r.kind === 'PAY'
        ? 'Payer mon inscription →'
        : 'Gérer mon inscription →'
  return {
    to,
    subject: `${r.kind === 'OFFER' || r.kind === 'PAY' ? 'Place libérée' : r.kind === 'CUT_IN' || r.kind === 'CUT_OUT' ? 'Résultat du cut' : 'Liste d’attente'} · ${r.tournament} · ${r.event}`,
    text: `${r.tournament} (${r.event}) : ${line}${r.url ? `\n\n${r.url}` : ''}`,
    html: frame(
      `<p><b>${esc(r.tournament)}</b> (${esc(r.event)})</p><p>${esc(line)}</p>${
        r.url && r.kind !== 'EXPIRED'
          ? `<p><a href="${r.url}" style="display:inline-block;background:#111;color:#fff;padding:16px 22px;text-decoration:none;font:400 20px/1 Anton,Impact,sans-serif;text-transform:uppercase">${action}</a></p>`
          : ''
      }`,
    ),
  }
}

/** Décision du JAP sur une inscription « à valider » (PJA-54), avec son message éventuel. */
export function decisionMail(
  to: string,
  r: {
    tournament: string
    event: string
    players: string[]
    status: string
    waitlistRank: number | null
    message: string
  },
): MailContent {
  const state = stateOf(r.status, r.waitlistRank)
  const pair = r.players.join(' / ')
  const note = r.message ? `\n\nMessage du juge-arbitre : ${r.message}` : ''
  return {
    to,
    subject: `Inscription ${r.tournament} · ${r.event}`,
    text: `Ton inscription au tournoi ${r.tournament} (${r.event}) est ${state}.\nPaire : ${pair}${note}`,
    html: frame(`<p>Ton inscription au tournoi <b>${esc(r.tournament)}</b> (${esc(r.event)}) est <b>${esc(state)}</b>.</p>
<p>Paire : ${esc(pair)}</p>${r.message ? `<p>Message du juge-arbitre : ${esc(r.message)}</p>` : ''}`),
  }
}

/** Inscription « à valider » : le JAP est prévenu avec les motifs (PJA-54). */
export function pendingMail(
  to: string[],
  r: { tournament: string; event: string; players: string[]; reasons: string[]; url: string },
): MailContent {
  const pair = r.players.join(' / ')
  return {
    to: to.join(', '),
    subject: `À valider · ${r.tournament} · ${r.event}`,
    text: `Inscription en ligne à valider : ${pair}\n${r.reasons.map((x) => `- ${x}`).join('\n')}\n\n${r.url}`,
    html: frame(`<p>Inscription en ligne à valider : <b>${esc(pair)}</b> (${esc(r.event)})</p>
<ul>${r.reasons.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
<p><a href="${r.url}">Ouvrir l'épreuve →</a></p>`),
  }
}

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
    /** Épreuve payante : place tenue jusqu'à cette date (PJA-56). */
    payBefore?: Date | null
  },
): MailContent {
  const state = r.payBefore
    ? `réservée : règle l'inscription avant le ${r.payBefore.toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'full', timeStyle: 'short' })}, sinon la place passe à la paire suivante`
    : stateOf(r.status, r.waitlistRank)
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
