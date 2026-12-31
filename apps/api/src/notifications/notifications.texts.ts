import {
  formatDateTime,
  gsm,
  type Locale,
  mailKit,
  translate,
  translateLabel,
} from '@padelja/shared'
import { mailText } from '../mail/mail.i18n'
import type { MailContent } from '../mail/mail.service'
import type { PushNote } from '../push/push.service'

const { button, esc, mailPage, p } = mailKit
const DAY = 86_400_000
const dayOf = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })

/** « 18h30 » le jour même, « samedi 9h15 » dans la semaine, « samedi 6 février 9h15 » au-delà. */
export function shortWhen(locale: Locale, at: string | Date, now = new Date()) {
  const d = new Date(at)
  const hour = mailText(locale).hour(d)
  if (dayOf(d) === dayOf(now)) return hour
  const near = d > now && d.getTime() - now.getTime() < 6 * DAY
  const day = formatDateTime(locale, d, {
    weekday: 'long',
    ...(!near && { day: 'numeric', month: 'long' }),
  })
  return `${day} ${hour}`
}

/** « samedi 9h15, Piste 3 » */
export const whenWhere = (locale: Locale, at: string | Date, court?: string | null) =>
  [shortWhen(locale, at), court && translateLabel(locale, court)].filter(Boolean).join(', ')

/** « Je confirme » / « Je ne peux pas » depuis la notification, pour l'horaire annoncé. */
export const respondFrom = (
  env: { BETTER_AUTH_URL: string },
  convocationId: string,
  at: string,
  locale: Locale,
): PushNote['respond'] => ({
  id: convocationId,
  url: `${env.BETTER_AUTH_URL}/public/convocations/${convocationId}/response`,
  at,
  confirm: translate(locale, 'pair.confirm'),
  decline: translate(locale, 'pair.decline'),
  confirmed: translate(locale, 'pair.confirmed'),
  declined: translate(locale, 'pair.declinedLong'),
  failed: translate(locale, 'notif.respondFailed'),
})

/** E-mail d'une notification qui n'a pas de modèle à elle : même texte, un bouton vers la bonne page. */
export function noticeMail(
  to: string,
  n: {
    tournament: string
    title: string
    body: string
    url?: string
    button?: string
    appUrl: string
  },
  locale: Locale,
): MailContent {
  return {
    to,
    subject: `${n.title} · ${n.tournament}`,
    text: [n.body, n.url].filter(Boolean).join('\n\n'),
    html: mailPage({
      lang: locale,
      title: n.title,
      context: n.tournament,
      preheader: n.body,
      body: `${p(esc(n.body))}
${n.url ? button(n.url, n.button ?? translate(locale, 'notif.open')) : ''}`,
      footer: esc(translate(locale, 'notif.mailFooter', { url: `${n.appUrl}/profil-joueur` })),
    }),
  }
}

/** Caractères typographiques hors alphabet SMS : un seul suffit à couper les SMS à 70 caractères. */
const PLAIN: Record<string, string> = { '’': "'", '«': '"', '»': '"', '“': '"', '”': '"', '·': '-' }

/** SMS d'une notification : 160 caractères au plus, le lien n'est jamais coupé. */
export function noticeSms(tournament: string, n: { title: string; body: string; url?: string }) {
  const text = gsm(
    `${tournament.slice(0, 30)} : ${n.title}. ${n.body}`.replace(/[’«»“”·]/g, (c) => PLAIN[c] ?? c),
  )
  const tail = n.url ? ` ${n.url}` : ''
  return text.slice(0, Math.max(0, 160 - tail.length)) + tail
}
