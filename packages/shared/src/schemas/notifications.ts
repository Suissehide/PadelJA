import { z } from 'zod'

/** Notifications aux joueurs (PJA-141) : trois types, trois canaux, réglés par le joueur. */
export const NOTIFICATION_TYPES = ['SPOT', 'CONVOCATION', 'RESULT'] as const
export type NotificationType = (typeof NOTIFICATION_TYPES)[number]
export const NOTIFICATION_CHANNELS = ['push', 'email', 'sms'] as const
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number]

const channelsSchema = z.object({ push: z.boolean(), email: z.boolean(), sms: z.boolean() })
/** Type coupé = aucun canal : plus rien ne part, même ce que le JAP envoie. */
export const notificationPrefsSchema = z.object({
  SPOT: channelsSchema,
  CONVOCATION: channelsSchema,
  RESULT: channelsSchema,
})
export type NotificationPrefs = z.infer<typeof notificationPrefsSchema>

/** Sans réglage, et pour un joueur sans compte : e-mail pour ce qui demande une réponse, jamais de SMS. */
export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  SPOT: { push: true, email: true, sms: false },
  CONVOCATION: { push: true, email: true, sms: false },
  RESULT: { push: true, email: false, sms: false },
}

/** Ce qui est annoncé au joueur. */
export const notificationKindSchema = z.enum([
  'OFFER',
  'PAY',
  'PROMOTED',
  'EXPIRED',
  'OFFER_REMINDER',
  'SPOT_OPEN',
  'CONVOCATION',
  'MOVED',
  'CONVOCATION_REMINDER',
  'CALL',
  'RECALL',
  'RESULT',
  'RESULT_CORRECTED',
  'FINAL',
])
export type NotificationKind = z.infer<typeof notificationKindSchema>

export const myNotificationsSchema = z.object({
  prefs: notificationPrefsSchema,
  /** Appareils du compte qui reçoivent les notifications. */
  devices: z.number().int(),
})
export type MyNotifications = z.infer<typeof myNotificationsSchema>

/** Épreuves complètes que le joueur suit pour être prévenu d'une place. */
export const spotWatchesSchema = z.object({ eventIds: z.array(z.string()) })

/** Journal vu par le JAP : qui a été prévenu, par quel canal. */
export const notificationLogSchema = z.array(
  z.object({
    id: z.string(),
    at: z.iso.datetime(),
    kind: notificationKindSchema,
    /** Paire concernée ; null : joueurs qui suivaient une épreuve complète. */
    team: z.string().nullable(),
    deliveries: z.array(
      z.object({
        recipient: z.string().nullable(),
        channel: z.enum(['PUSH', 'EMAIL', 'SMS', 'NONE']),
        status: z.enum(['SENT', 'FAILED', 'OPTED_OUT', 'NO_DEVICE', 'UNREACHABLE']),
      }),
    ),
  }),
)
export type NotificationLog = z.infer<typeof notificationLogSchema>

/**
 * Services de push des navigateurs. L'API écrit à l'adresse donnée par l'appareil : la limiter à ces
 * hôtes empêche de lui faire appeler un serveur quelconque.
 */
const PUSH_ENDPOINT =
  /^https:\/\/(fcm\.googleapis\.com|jmt17\.google\.com|([a-z0-9-]+\.)*(push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com))\/\S+$/

const base64url = z.string().regex(/^[A-Za-z0-9_-]+=*$/)
/** Appareil à prévenir : jeton Expo (app native, PJA-61) ou abonnement push du navigateur. */
export const pushSubscriptionSchema = z.union([
  z.object({
    token: z.string().regex(/^Expo(nent)?PushToken\[.+\]$/),
    platform: z.enum(['ios', 'android']).default('android'),
  }),
  z.object({
    token: z.string().max(1000).regex(PUSH_ENDPOINT, 'Service de notification inconnu'),
    platform: z.literal('web'),
    keys: z.object({ p256dh: base64url.min(80).max(100), auth: base64url.min(20).max(30) }),
  }),
])
export type PushSubscriptionInput = z.infer<typeof pushSubscriptionSchema>
export const pushUnsubscribeSchema = z.object({ token: z.string().min(1).max(1000) })
/** Clé publique VAPID du serveur ; null : push web pas configuré. */
export const pushKeySchema = z.object({ key: z.string().nullable() })
