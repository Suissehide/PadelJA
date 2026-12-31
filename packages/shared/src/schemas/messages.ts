import { z } from 'zod'
import {
  DEFAULT_LOCALE,
  formatDateTime,
  LOCALES,
  type Locale,
  translate,
  translateLabel,
} from '../i18n'
import { gsm, SMS_MAX, smsLength } from '../sms'

/** Message du JA aux joueurs (PJA-124) : modèles traduits dans la langue de chacun, ou texte libre. */
export const messageKindSchema = z.enum(['DELAY', 'RAIN', 'VENUE', 'FREE'])
/** Tout le tournoi, une épreuve, les paires d'un créneau, les paires pas encore pointées. */
export const messageAudienceSchema = z.enum(['ALL', 'EVENT', 'SLOT', 'ABSENT'])
export const messageChannelSchema = z.enum(['EMAIL', 'SMS', 'PUSH', 'BANNER'])
/** Durée du bandeau : 2 heures, jusqu'à la fin de la journée, jusqu'à la fin du tournoi. */
export const bannerDurationSchema = z.enum(['HOURS', 'DAY', 'TOURNAMENT'])

const contentSchema = z.object({
  kind: messageKindSchema,
  /** Retard, en minutes (DELAY). */
  minutes: z.number().int().min(5).max(600).nullable().default(null),
  /** Nouveau lieu (VENUE). */
  place: z.string().trim().max(80).nullable().default(null),
  /** Texte libre, envoyé tel quel ; facultatif avec un modèle. */
  text: z.string().trim().max(500).default(''),
})
const targetSchema = z.object({
  audience: messageAudienceSchema,
  eventId: z.string().nullable().default(null),
  slotAt: z.iso.datetime().nullable().default(null),
})

/** Ce qui manque au contenu pour être envoyé. */
export function messageComplete(m: MessageContent) {
  if (m.kind === 'DELAY') return !!m.minutes
  if (m.kind === 'VENUE') return !!m.place?.trim()
  return m.kind === 'RAIN' || !!m.text.trim()
}

export const sendMessageSchema = contentSchema
  .extend(targetSchema.shape)
  .extend({
    channels: z.array(messageChannelSchema).min(1).max(4),
    bannerFor: bannerDurationSchema.default('DAY'),
    /** Référence posée par l'app : le même envoi demandé deux fois ne part qu'une fois. */
    clientRef: z.string().min(8).max(64),
  })
  .refine(messageComplete, { message: 'Message incomplet' })
  .refine((m) => m.audience !== 'EVENT' || m.eventId, {
    message: 'Épreuve manquante',
    path: ['eventId'],
  })
  .refine((m) => m.audience !== 'SLOT' || m.slotAt, {
    message: 'Créneau manquant',
    path: ['slotAt'],
  })

/** Bandeau de la page publique et de la TV : aucun nom de joueur, l'app le compose dans la langue du lecteur. */
export const publicMessageSchema = contentSchema.extend({
  id: z.string(),
  audience: messageAudienceSchema,
  eventLabel: z.string().nullable(),
  slotAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
})

export const tournamentMessageSchema = publicMessageSchema.extend({
  author: z.string().nullable(),
  channels: z.array(messageChannelSchema),
  pairs: z.number().int(),
  /** Partis à ce stade : l'envoi se fait en tâche de fond. */
  emails: z.number().int(),
  sms: z.number().int(),
  pushes: z.number().int(),
  /** E-mails et SMS refusés. */
  failures: z.number().int(),
  /** NO_CREDITS : crédits SMS épuisés en route. */
  smsIssue: z.string().nullable(),
  /** Fin de l'envoi ; null = en cours. */
  sentAt: z.iso.datetime().nullable(),
  /** Le bandeau s'affiche encore. */
  bannerOn: z.boolean(),
})

export const messagesViewSchema = z.object({
  tournament: z.string(),
  /** Le tournoi a une page publique (pas un brouillon). */
  published: z.boolean(),
  /** Crédits SMS du club (1 crédit = 1 SMS). */
  credits: z.number().int(),
  /** Destinataires possibles, avec ce qui partirait par chaque moyen. */
  audiences: z.array(
    targetSchema.extend({
      eventLabel: z.string().nullable(),
      pairs: z.number().int(),
      emails: z.number().int(),
      /** SMS = crédits décomptés : un par paire qui a un mobile. */
      sms: z.number().int(),
      devices: z.number().int(),
    }),
  ),
  messages: z.array(tournamentMessageSchema),
})

export type MessageKind = z.infer<typeof messageKindSchema>
export type MessageChannel = z.infer<typeof messageChannelSchema>
export type BannerDuration = z.infer<typeof bannerDurationSchema>
export type MessageContent = Pick<
  z.infer<typeof contentSchema>,
  'kind' | 'minutes' | 'place' | 'text'
>
export type SendMessage = z.infer<typeof sendMessageSchema>
export type PublicMessage = z.infer<typeof publicMessageSchema>
export type TournamentMessage = z.infer<typeof tournamentMessageSchema>
export type MessagesView = z.infer<typeof messagesViewSchema>

/** Titre court : « Retard », « Pluie »… */
export const messageTitle = (kind: MessageKind, locale: Locale = DEFAULT_LOCALE) =>
  translate(locale, `message.title.${kind}`)

/** Le message dans la langue du lecteur ; le texte libre reste comme le JA l'a écrit. */
export function messageText(m: MessageContent, locale: Locale = DEFAULT_LOCALE) {
  const text = m.text.trim()
  if (m.kind === 'FREE') return text
  const line = translate(locale, `message.text.${m.kind}`, {
    minutes: m.minutes ?? '?',
    place: m.place?.trim() || '…',
  })
  return text ? `${line} ${text}` : line
}

/** À qui s'adresse un bandeau public ; null pour tout le tournoi. */
export function messageScope(
  m: { audience: string; eventLabel: string | null; slotAt: string | null },
  locale: Locale = DEFAULT_LOCALE,
) {
  if (m.audience === 'EVENT') return m.eventLabel && translateLabel(locale, m.eventLabel)
  if (m.audience === 'SLOT' && m.slotAt)
    return translate(locale, 'message.scope.SLOT', {
      time: formatDateTime(locale, m.slotAt, {
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }),
    })
  return m.audience === 'ABSENT' ? translate(locale, 'message.scope.ABSENT') : null
}

/** SMS du message, avec le nom du tournoi en tête. Peut dépasser 160 caractères : voir `messageSmsLength`. */
export const messageSms = (
  tournament: string,
  m: MessageContent,
  locale: Locale = DEFAULT_LOCALE,
) =>
  gsm(
    translate(locale, 'sms.message', {
      tournament: tournament.slice(0, 30),
      text: messageText(m, locale),
    }),
  )

/** Longueur du SMS dans la langue la plus bavarde : au-delà de SMS_MAX, l'envoi par SMS est refusé. */
export const messageSmsLength = (tournament: string, m: MessageContent) =>
  Math.max(...LOCALES.map((l) => smsLength(messageSms(tournament, m, l))))
export const messageFitsSms = (tournament: string, m: MessageContent) =>
  messageSmsLength(tournament, m) <= SMS_MAX
