import { mailKit } from '@padelja/shared'
import type { MailContent } from '../mail/mail.service'

const { b, board, button, esc, list, mailPage, note, p, quote } = mailKit

const stateOf = (status: string, rank: number | null) =>
  status === 'SOLO'
    ? 'enregistrée seule : le juge-arbitre te trouvera un partenaire et tu seras prévenu'
    : status === 'WAITLIST'
      ? `en liste d'attente (n° ${rank ?? '?'}) : tu seras prévenu si une place se libère`
      : status === 'PENDING_VALIDATION'
        ? 'en attente de validation par le juge-arbitre'
        : status === 'WITHDRAWN'
          ? 'refusée par le juge-arbitre'
          : 'enregistrée'

/** L'état en deux ou trois mots, pour le panneau. */
const boardOf = (status: string, rank: number | null) =>
  status === 'SOLO'
    ? 'Seul'
    : status === 'WAITLIST'
      ? `Attente n° ${rank ?? '?'}`
      : status === 'PENDING_VALIDATION'
        ? 'À valider'
        : status === 'WITHDRAWN'
          ? 'Refusée'
          : 'Inscrite'

/** La conséquence pour le joueur, sous le panneau. */
const nextOf = (status: string) =>
  status === 'SOLO'
    ? 'Le juge-arbitre te cherche un partenaire'
    : status === 'WAITLIST'
      ? 'Tu seras prévenu si une place se libère'
      : status === 'PENDING_VALIDATION'
        ? 'Le juge-arbitre doit encore la valider'
        : status === 'WITHDRAWN'
          ? 'Inscription refusée par le juge-arbitre'
          : 'Ta place est réservée'

const paris = (d: Date, o: Intl.DateTimeFormatOptions) =>
  d.toLocaleString('fr-FR', { timeZone: 'Europe/Paris', ...o })

/** Échéance au panneau : l'heure en grand, le jour dessous. */
const deadline = (d: Date, verb: string, tone?: 'alerte') =>
  board(
    paris(d, { hour: '2-digit', minute: '2-digit' }).replace(':', 'h'),
    `${verb} avant le ${paris(d, { weekday: 'long', day: 'numeric', month: 'long' })}`,
    { tone },
  )

const PLAYER_FOOTER =
  'Tu reçois cet e-mail parce que ta paire est inscrite à ce tournoi sur Padel JA. Le lien de gestion est personnel : ne le transfère pas.'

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

const WAITLIST_TITLE = {
  OFFER: 'Une place se libère',
  PROMOTED: 'Ta paire est titulaire',
  PAY: 'Une place t’attend',
  EXPIRED: 'Place expirée',
  CUT_IN: 'Retenus au cut',
  CUT_OUT: 'En liste d’attente',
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
      ? 'Confirmer ma place'
      : r.kind === 'PAY'
        ? 'Payer mon inscription'
        : 'Gérer mon inscription'
  return {
    to,
    subject: `${r.kind === 'OFFER' || r.kind === 'PAY' ? 'Place libérée' : r.kind === 'CUT_IN' || r.kind === 'CUT_OUT' ? 'Résultat du cut' : 'Liste d’attente'} · ${r.tournament} · ${r.event}`,
    text: `${r.tournament} (${r.event}) : ${line}${r.url ? `\n\n${r.url}` : ''}`,
    html: mailPage({
      title: WAITLIST_TITLE[r.kind],
      context: r.tournament,
      preheader: line,
      body: `${p(`${b(r.tournament)}, ${esc(r.event)}`)}
${p(esc(line))}
${r.expiresAt && (r.kind === 'OFFER' || r.kind === 'PAY') ? deadline(r.expiresAt, r.kind === 'PAY' ? 'À régler' : 'À confirmer', 'alerte') : ''}
${r.url && r.kind !== 'EXPIRED' ? button(r.url, action) : ''}`,
      footer: PLAYER_FOOTER,
    }),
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
    html: mailPage({
      title: 'Décision du juge-arbitre',
      context: r.tournament,
      preheader: `Ton inscription est ${state}.`,
      body: `${p(`${b(r.tournament)}, ${esc(r.event)}<br>Paire ${b(pair)}`)}
${board(boardOf(r.status, r.waitlistRank), nextOf(r.status), { tone: r.status === 'WITHDRAWN' ? 'alerte' : undefined })}
${r.message ? quote(r.message, 'Le juge-arbitre') : ''}`,
      footer: PLAYER_FOOTER,
    }),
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
    html: mailPage({
      title: 'Inscription à valider',
      context: r.tournament,
      preheader: `${pair} (${r.event}) attend ta décision.`,
      body: `${p(`La paire ${b(pair)} s’est inscrite en ligne en ${b(r.event)}. L’inscription attend ta décision :`)}
${list(r.reasons)}
${button(r.url, 'Ouvrir l’épreuve')}`,
      footer: 'Tu reçois cet e-mail parce que tu es juge-arbitre de ce tournoi.',
    }),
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
    html: mailPage({
      title: 'Inscription reçue',
      context: r.tournament,
      preheader: `Ton inscription en ${r.event} est ${r.payBefore ? 'réservée' : stateOf(r.status, r.waitlistRank)}.`,
      body: `${p(`${b(r.tournament)}, ${esc(r.event)}<br>Paire ${b(pair)}`)}
${r.payBefore ? deadline(r.payBefore, 'À régler', 'alerte') : board(boardOf(r.status, r.waitlistRank), nextOf(r.status))}
${r.payBefore ? p('Sans paiement à temps, la place passe à la paire suivante.') : ''}
${button(r.url, 'Gérer mon inscription')}
${note('Ce lien permet de modifier ton contact ou de te désister, sans compte.')}`,
      footer: PLAYER_FOOTER,
    }),
  }
}

const longDate = (d: Date) =>
  d.toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'full', timeStyle: 'short' })
const euro = (c: number) => `${(c / 100).toFixed(2).replace('.', ',')} €`

const SHARE_TEXT = {
  /** Inscription faite par le partenaire : chacun paie sa part. */
  PAY: 'Ta paire est inscrite. Chaque joueur règle sa part : voici la tienne.',
  /** Le JA a formé la paire avec deux joueurs inscrits seuls. */
  PAIRED: 'Le juge-arbitre t’a trouvé un partenaire.',
  /** Le partenaire a payé : il reste ta part pour confirmer la place. */
  PARTNER_PAID: 'Ton partenaire a réglé sa part. Il reste la tienne pour confirmer la place.',
  /** Délai passé sans la part du partenaire : le joueur qui a payé peut régler le reste. */
  REMINDER:
    'Ton partenaire n’a pas encore réglé sa part. Tu peux payer le reste pour garder la place.',
}

/** Lien de paiement d'une part (paiement par joueur) ou relance pour payer le reste. */
export function shareMail(
  to: string,
  r: {
    kind: keyof typeof SHARE_TEXT
    tournament: string
    event: string
    players: string[]
    /** Montant à régler par ce lien (part du joueur, ou le reste de la paire pour une relance). */
    amountCents: number | null
    payBefore: Date | null
    status: string
    url: string
  },
): MailContent {
  const line = SHARE_TEXT[r.kind]
  const pair = r.players.join(' / ')
  const pay = r.amountCents && r.payBefore
  return {
    to,
    subject: `${r.kind === 'REMINDER' ? 'Paiement en attente' : r.kind === 'PAIRED' ? 'Partenaire trouvé' : 'Ta part à régler'} · ${r.tournament} · ${r.event}`,
    text: `${r.tournament} (${r.event}) : ${line}\nPaire : ${pair}${pay ? `\nÀ régler : ${euro(r.amountCents ?? 0)} avant le ${longDate(r.payBefore as Date)}` : ''}\n\n${r.url}`,
    html: mailPage({
      title:
        r.kind === 'REMINDER'
          ? 'Il manque une part'
          : r.kind === 'PAIRED'
            ? 'Partenaire trouvé'
            : 'Ta part à régler',
      context: r.tournament,
      preheader: line,
      body: `${p(`${b(r.tournament)}, ${esc(r.event)}<br>Paire ${b(pair)}`)}
${p(esc(line))}
${pay ? deadline(r.payBefore as Date, `${euro(r.amountCents ?? 0)} à régler`, 'alerte') : board(boardOf(r.status, null), nextOf(r.status))}
${pay ? p('La place est confirmée quand les deux parts sont réglées.') : ''}
${button(r.url, pay ? (r.kind === 'REMINDER' ? 'Payer le reste' : 'Payer ma part') : 'Voir mon inscription')}`,
      footer: PLAYER_FOOTER,
    }),
  }
}
