import { z } from 'zod'
import { DEFAULT_LOCALE, formatDateTime, type Locale, translate, translateLabel } from '../i18n'
import { mapItemSchema } from './clubMap'
import { publicBrandSchema, tvConfigSchema } from './clubs'
import { drawViewSchema } from './draws'
import { matchStatusSchema } from './enums'
import { matchScoreSchema, publicTournamentSchema } from './models'
import { poolsViewSchema } from './pools'
import { availabilitySlotsSchema } from './registrations'

export const scheduleMatchSchema = z.object({
  id: z.string(),
  eventId: z.string(),
  eventLabel: z.string(),
  /** « Poule B · T2 », « Demi-finales »… */
  label: z.string(),
  teamAId: z.string().nullable(),
  teamBId: z.string().nullable(),
  teamA: z.string().nullable(),
  teamB: z.string().nullable(),
  status: matchStatusSchema,
  courtId: z.string().nullable(),
  scheduledAt: z.iso.datetime().nullable(),
  /** Heure réelle de début (match lancé). */
  startedAt: z.iso.datetime().nullable(),
  finishedAt: z.iso.datetime().nullable(),
  /** Version du match (contrôle des saisies concurrentes). */
  version: z.number().int(),
  locked: z.boolean(),
  /** Matchs à terminer avant (tour précédent, poules avant le tableau). */
  after: z.array(z.string()),
  final: z.boolean(),
  durationMin: z.number().int(),
  restMin: z.number().int(),
  /** Places en jeu dans le tableau (« 1-4 » = demi-finale), null en poule (règle des balles, PJA-93). */
  section: z.string().nullable().optional(),
  /** Boîtes de balles ouvertes sur ce match (PJA-93). */
  ballBoxes: z.number().int().optional(),
  /** Format joué (celui de l'épreuve, relevé au minimum du tour ou forcé par le JAP). */
  matchFormat: z.string().optional(),
  /** Le cahier des charges demande 3 balles neuves pour ce match (rappel au lancement, PJA-137). */
  newBalls: z.boolean().optional(),
  /** Score du match terminé (jeux par set). */
  score: matchScoreSchema.nullable().optional(),
})

const hhmm15 = z.string().regex(/^([01]\d|2[0-3]):(00|15|30|45)$|^24:00$/)
/** Plage d'indisponibilité d'une piste, un jour donné, au quart d'heure. */
export const courtClosureSchema = z
  .object({
    courtId: z.string(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    from: hhmm15,
    to: hhmm15,
  })
  .refine((c) => c.from < c.to, { message: 'Fin avant le début' })
export const courtClosuresSchema = z.object({ closures: z.array(courtClosureSchema).max(200) })
export type CourtClosure = z.infer<typeof courtClosureSchema>

export const scheduleViewSchema = z.object({
  /** Dates « AAAA-MM-JJ » et horaires « HH:MM » du tournoi, en heure locale du club. */
  startsOn: z.string(),
  endsOn: z.string(),
  dayStartsAt: z.string(),
  dayEndsAt: z.string(),
  courts: z.array(z.object({ id: z.string(), name: z.string(), central: z.boolean() })),
  matches: z.array(scheduleMatchSchema),
  /**
   * Durées réelles par format (PJA-89) : moyenne des matchs terminés du tournoi ; appliquée au planning
   * quand l'écart avec la durée par défaut dépasse 10 % (au moins 3 matchs).
   */
  durations: z.array(
    z.object({
      format: z.string(),
      defaultMin: z.number().int(),
      realMin: z.number().int().nullable(),
      samples: z.number().int(),
      applied: z.boolean(),
    }),
  ),
  /** Indisponibilités des pistes préparées avant le tournoi (PJA-119). */
  courtClosures: z.array(courtClosureSchema),
  /** Disponibilités structurées par paire (PJA-118), vue du JAP seulement. */
  availability: z.record(z.string(), availabilitySlotsSchema).optional(),
})

export const saveScheduleSchema = z.object({
  /** Replanification en direct : motif journalisé (retard, piste fermée, forfait). */
  reason: z.string().max(200).optional(),
  slots: z.array(
    z.object({
      matchId: z.string(),
      courtId: z.string().nullable(),
      scheduledAt: z.iso.datetime().nullable(),
      locked: z.boolean(),
    }),
  ),
})

export const convocationChannelSchema = z.enum(['EMAIL', 'SMS', 'WHATSAPP'])

/** Une paire et son prochain match à convoquer. */
export const convocationTeamSchema = z.object({
  teamId: z.string(),
  team: z.string(),
  eventId: z.string(),
  eventLabel: z.string(),
  /** Pointage à l'accueil (le JAP compare avec le jour du match). */
  checkedInAt: z.iso.datetime().nullable(),
  emails: z.array(z.string()),
  phone: z.string().nullable(),
  match: z
    .object({
      id: z.string(),
      label: z.string(),
      scheduledAt: z.iso.datetime(),
      court: z.string().nullable(),
      opponent: z.string().nullable(),
    })
    .nullable(),
  /**
   * TODO : pas convoquée ; SENT : envoyée ; READ : lien ouvert ; STALE : horaire changé depuis l'envoi ;
   * CONFIRMED / DECLINED : réponse du joueur ou statut posé par le JAP (PJA-120).
   */
  status: z.enum(['NONE', 'TODO', 'SENT', 'READ', 'STALE', 'CONFIRMED', 'DECLINED']),
  channel: z.enum(['EMAIL', 'SMS', 'WHATSAPP', 'PUSH', 'ONSITE', 'PHONE']).nullable(),
  comment: z.string().nullable(),
  respondedAt: z.iso.datetime().nullable(),
  sentAt: z.iso.datetime().nullable(),
  readAt: z.iso.datetime().nullable(),
  /** Reste à payer par la paire (PJA-58), encaissable au pointage. */
  dueCents: z.number().int(),
})
export const convocationsSchema = z.object({
  tournament: z.string(),
  teams: z.array(convocationTeamSchema),
  /** SMS (PJA-60) : crédits du club, coût du tournoi, appel des matchs au lancement. */
  sms: z.object({
    credits: z.number().int(),
    sent: z.number().int(),
    delivered: z.number().int(),
    failed: z.number().int(),
    matchCalls: z.boolean(),
  }),
})
/** Statut et moyen de convocation posés par le JAP (PJA-120), avec un commentaire. */
export const convocationUpdateSchema = z.object({
  status: z.enum(['PENDING', 'CONFIRMED', 'DECLINED']),
  channel: z.enum(['EMAIL', 'SMS', 'WHATSAPP', 'ONSITE', 'PHONE']),
  comment: z.string().trim().max(200).default(''),
})
/** Réponse du joueur depuis son lien de convocation. */
export const convocationResponseSchema = z.object({ response: z.enum(['CONFIRMED', 'DECLINED']) })

export const smsSettingsSchema = z.object({ matchCalls: z.boolean() })

/** Appel des matchs (au lancement sur une piste et au rappel) : notification, SMS, ou les deux. */
export const matchCallSettingsInputSchema = z.object({ push: z.boolean(), sms: z.boolean() })
export const matchCallSettingsSchema = matchCallSettingsInputSchema.extend({
  /** Crédits SMS du club (1 crédit = 1 SMS France). */
  credits: z.number().int(),
})
export type MatchCallSettings = z.infer<typeof matchCallSettingsSchema>

/** Règles du cahier des charges FFT appliquées par le tournoi (PJA-137). */
export const fftSettingsSchema = z.object({
  /** Relever chaque tour au format minimum de la catégorie, à la génération des matchs. */
  minFormats: z.boolean(),
  /** Rappeler les 3 balles neuves au lancement d'un match. */
  newBalls: z.boolean(),
})
export type FftSettings = z.infer<typeof fftSettingsSchema>

/** Rappel d'un match appelé : à toutes ses paires, ou seulement à celles données (absentes). */
export const recallMatchSchema = z.object({ teamIds: z.array(z.string()).max(2).optional() })
/** Ce qui est parti : notifications acceptées par le service push, SMS envoyés, et pourquoi un SMS manque. */
export const matchCallResultSchema = z.object({
  push: z.number().int(),
  sms: z.number().int(),
  /** NO_CREDITS : plus de crédits ; NO_PHONE : aucun numéro connu ; null : rien à signaler. */
  smsIssue: z.enum(['NO_CREDITS', 'NO_PHONE']).nullable(),
})
export type MatchCallResult = z.infer<typeof matchCallResultSchema>

export const checkInSchema = z.object({ teamId: z.string(), present: z.boolean() })

export const sendConvocationsSchema = z.object({
  teamIds: z.array(z.string()).min(1),
  channel: convocationChannelSchema,
  /** Envoi différé (e-mail ou SMS) : la convocation part à cette heure, sans action du JAP. */
  sendAt: z.iso.datetime().optional(),
})
export const sentConvocationsSchema = z.object({
  /** Envoi différé : heure programmée (rien n'est encore envoyé). */
  scheduledFor: z.iso.datetime().optional(),
  sent: z.array(
    z.object({
      teamId: z.string(),
      url: z.string(),
      text: z.string(),
      phone: z.string().nullable(),
      emails: z.number().int(),
      sms: z.number().int(),
    }),
  ),
  /** NO_CREDITS : crédits SMS épuisés, une partie n'est pas partie. */
  smsIssue: z.string().nullable().optional(),
})

/** Page ouverte par le joueur depuis sa convocation (sans compte) : vaut accusé de lecture. */
/** Page « ma paire » (lien de convocation, sans compte) : prochain match en direct et matchs joués. */
export const publicConvocationSchema = z.object({
  tournament: z.string(),
  /** Pour suivre le canal public du tournoi. */
  tournamentId: z.string(),
  code: z.string(),
  eventLabel: z.string(),
  team: z.string(),
  /** Réponse déjà donnée à cette convocation (PJA-120). */
  response: z.enum(['CONFIRMED', 'DECLINED']).nullable(),
  next: z
    .object({
      label: z.string(),
      scheduledAt: z.iso.datetime().nullable(),
      court: z.string().nullable(),
      opponent: z.string().nullable(),
      status: matchStatusSchema,
      /** Horaire changé depuis la convocation : le joueur voit le nouvel horaire. */
      changed: z.boolean(),
    })
    .nullable(),
  played: z.array(
    z.object({
      label: z.string(),
      opponent: z.string().nullable(),
      score: z.string(),
      won: z.boolean(),
    }),
  ),
})

/** Texte de convocation (e-mail et WhatsApp). Heure de Paris. */
export function convocationText(
  c: {
    tournament: string
    eventLabel: string
    label: string
    scheduledAt: string
    court: string | null
    opponent: string | null
    url: string
  },
  locale: Locale = DEFAULT_LOCALE,
) {
  // ponytail: fuseau Europe/Paris en dur, tous les clubs pilotes sont en France métropolitaine
  const when = formatDateTime(locale, c.scheduledAt, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  })
  const l = (x: string) => translateLabel(locale, x)
  return [
    translate(locale, 'mail.convocation.heading', { tournament: c.tournament }),
    `${l(c.eventLabel)} · ${l(c.label)}`,
    `${when}${c.court ? `, ${l(c.court)}` : ''}`,
    c.opponent ? `${translate(locale, 'mail.convocation.against')} ${c.opponent}` : null,
    translate(locale, 'mail.convocation.confirmRead', { url: c.url }),
  ]
    .filter(Boolean)
    .join('\n')
}

export type ScheduleView = z.infer<typeof scheduleViewSchema>
export type ScheduleMatch = z.infer<typeof scheduleMatchSchema>
export type ConvocationTeam = z.infer<typeof convocationTeamSchema>

/** Page publique du tournoi (PJA-44) : ordre de jeu, tableaux et poules, noms des moins de 15 ans masqués. */
export const publicLiveSchema = z.object({
  tournament: publicTournamentSchema.extend({ id: z.string() }),
  /** Club Pro (PJA-71) : couleurs, logo, canaux et sponsors ; null en offre de base. */
  tv: z
    .object({
      color: z.string().nullable(),
      logoUrl: z.string().nullable(),
      centralCourt: z.string().nullable(),
      config: tvConfigSchema,
    })
    .nullable(),
  /** Marque blanche Club Pro (PJA-99) : logo et couleur sur la page publique ; null en offre de base. */
  brand: publicBrandSchema.nullable(),
  /** Pistes du tournoi, dans l'ordre du club (mode TV). */
  courts: z.array(z.string()),
  /** Plan du club (PJA-105) : pistes placées, indisponibles comprises. */
  courtMap: z
    .array(
      z.object({
        /** Numéro affiché (P1, P2…) : rang de la piste dans le club. */
        number: z.number().int(),
        name: z.string(),
        x: z.number().int(),
        y: z.number().int(),
        vertical: z.boolean(),
        active: z.boolean(),
      }),
    )
    .optional(),
  /** Éléments du club sur le plan (table JA, entrée, buvette…). */
  mapItems: z.array(mapItemSchema).optional(),
  matches: z.array(
    z.object({
      id: z.string(),
      eventLabel: z.string(),
      label: z.string(),
      teamA: z.string().nullable(),
      teamB: z.string().nullable(),
      status: matchStatusSchema,
      court: z.string().nullable(),
      scheduledAt: z.iso.datetime().nullable(),
      /** Chronomètre du mode TV (PJA-89). */
      startedAt: z.iso.datetime().nullable().optional(),
      /** Paire(s) rappelée(s) il y a moins de 10 min : clignotent sur l'écran TV. */
      recalled: z.enum(['A', 'B', 'AB']).nullable().optional(),
    }),
  ),
  events: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      draw: drawViewSchema.nullable(),
      pools: poolsViewSchema.nullable(),
    }),
  ),
})
export type PublicLive = z.infer<typeof publicLiveSchema>
export type PublicConvocation = z.infer<typeof publicConvocationSchema>

/** Un seul caractère hors de l'alphabet GSM (á, í, ó, ú en espagnol) ramène le SMS à 70 caractères. */
const gsm = (text: string) =>
  text.replace(/[áíóúÁÍÓÚ]/g, (c) => c.normalize('NFD').replace(/\p{M}/gu, ''))

/** SMS de convocation : moins de 160 caractères, sans donnée personnelle, lien vers la convocation. */
export function convocationSms(
  c: { tournament: string; label: string; scheduledAt: string; url: string },
  locale: Locale = DEFAULT_LOCALE,
) {
  const when = formatDateTime(locale, c.scheduledAt, {
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
  return gsm(
    translate(locale, 'sms.convocation', {
      tournament: c.tournament.slice(0, 30),
      when,
      match: translateLabel(locale, c.label).slice(0, 30),
      url: c.url,
    }),
  )
}

/** SMS d'appel au lancement du match sur une piste. */
export function matchCallSms(
  c: { tournament: string; label: string; court: string },
  locale: Locale = DEFAULT_LOCALE,
) {
  return gsm(
    translate(locale, 'sms.call', {
      tournament: c.tournament.slice(0, 30),
      match: translateLabel(locale, c.label).slice(0, 30),
      court: translateLabel(locale, c.court).slice(0, 20),
    }),
  )
}
export type Convocations = z.infer<typeof convocationsSchema>

/** Abonnement push d'un appareil à sa paire (PJA-61), jeton Expo. */
export const pushSubscriptionSchema = z.object({
  token: z.string().regex(/^Expo(nent)?PushToken\[.+\]$/),
  platform: z.enum(['ios', 'android']).default('android'),
})

/** Suivi des balles (PJA-93) : estimation réglementaire par épreuve, boîtes ouvertes, coût. */
export const ballsViewSchema = z.object({
  priceCents: z.number().int().nullable(),
  estimate: z.number().int(),
  opened: z.number().int(),
  costCents: z.number().int().nullable(),
  events: z.array(
    z.object({
      eventId: z.string(),
      label: z.string(),
      estimate: z.number().int(),
      opened: z.number().int(),
    }),
  ),
})
export const setBallBoxesSchema = z.object({ count: z.number().int().min(0).max(50) })
export const ballPriceSchema = z.object({
  priceCents: z.number().int().min(0).max(100_000).nullable(),
})
export type BallsView = z.infer<typeof ballsViewSchema>
