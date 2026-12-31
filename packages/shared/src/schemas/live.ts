import { z } from 'zod'

/** Messages Socket.IO du temps réel (PJA-41). */
export const LIVE = { WATCH: 'watch', UNWATCH: 'unwatch', EVENT: 'event' } as const

export const liveEventTypeSchema = z.enum([
  'match.started',
  'match.score',
  'match.finished',
  'schedule.changed',
  'convocation',
  'checkin',
  /** Paires déplacées dans un tableau (PJA-88). */
  'draw.changed',
  /** Photo ajoutée, retirée ou masquée (PJA-100). */
  'photos.changed',
  /** Paire rappelée sur sa piste : elle clignote sur l'écran TV. */
  'match.recalled',
  /** Message du JA envoyé, ou bandeau retiré (PJA-124). */
  'message',
])

/**
 * Événement d'un tournoi : seulement des identifiants, les clients rechargent ce qu'ils affichent.
 * Le canal public ne reçoit donc aucune donnée personnelle (les pages publiques masquent déjà les mineurs).
 */
export const liveEventSchema = z.object({
  tournamentId: z.string(),
  /** Numéro de séquence par tournoi, pour le rattrapage après coupure. */
  seq: z.number().int(),
  type: liveEventTypeSchema,
  matchId: z.string().optional(),
  at: z.iso.datetime(),
  /** Réservé au canal JA. */
  ja: z.boolean().optional(),
})

export const watchSchema = z.object({
  tournamentId: z.string(),
  channel: z.enum(['ja', 'public']),
  /** Dernier numéro reçu : l'accusé renvoie les événements manqués depuis. */
  since: z.number().int().optional(),
})

export type LiveEvent = z.infer<typeof liveEventSchema>
export type LiveEventType = z.infer<typeof liveEventTypeSchema>
export type Watch = z.infer<typeof watchSchema>
/** Accusé de `watch` : refus, ou événements manqués ; `reset` si le retard dépasse la mémoire du serveur. */
export type WatchAck =
  | { ok: false }
  | { ok: true; seq: number; missed: LiveEvent[]; reset: boolean }
