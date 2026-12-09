import { z } from 'zod'
import { matchStatusSchema } from './enums'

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
  locked: z.boolean(),
  /** Matchs à terminer avant (tour précédent, poules avant le tableau). */
  after: z.array(z.string()),
  final: z.boolean(),
  durationMin: z.number().int(),
  restMin: z.number().int(),
})

export const scheduleViewSchema = z.object({
  /** Dates « AAAA-MM-JJ » et horaires « HH:MM » du tournoi, en heure locale du club. */
  startsOn: z.string(),
  endsOn: z.string(),
  dayStartsAt: z.string(),
  dayEndsAt: z.string(),
  courts: z.array(z.object({ id: z.string(), name: z.string(), central: z.boolean() })),
  matches: z.array(scheduleMatchSchema),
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

export type ScheduleView = z.infer<typeof scheduleViewSchema>
export type ScheduleMatch = z.infer<typeof scheduleMatchSchema>
