import { z } from 'zod'
import { matchStatusSchema } from './enums'
import { matchScoreSchema } from './models'

export const generateDrawSchema = z.object({ format: z.enum(['TDL', 'TEE', 'TMC']) })

export const setMatchScoreSchema = z.object({
  score: matchScoreSchema.min(1),
  /** Version lue avant la saisie : refusée si quelqu'un a modifié le match entre-temps. */
  version: z.number().int().min(0),
  /** UUID de l'opération côté app : un rejeu ne crée pas de doublon. */
  operationId: z.string().min(8).max(64),
})

export const drawMatchSchema = z.object({
  id: z.string(),
  round: z.number().int(),
  order: z.number().int(),
  section: z.string(),
  label: z.string(),
  teamAId: z.string().nullable(),
  teamBId: z.string().nullable(),
  teamA: z.string().nullable(),
  teamB: z.string().nullable(),
  status: matchStatusSchema,
  score: matchScoreSchema.nullable(),
  winnerId: z.string().nullable(),
  version: z.number().int(),
})

export const drawViewSchema = z.object({
  stageId: z.string(),
  format: z.string(),
  size: z.number().int(),
  seed: z.string(),
  matches: z.array(drawMatchSchema),
  /** Rangs déjà fixés (paire → rang). */
  places: z.array(z.object({ teamId: z.string(), label: z.string(), place: z.number().int() })),
})

export const matchEventSchema = z.object({
  id: z.string(),
  type: z.string(),
  payload: z.unknown(),
  userName: z.string().nullable(),
  createdAt: z.iso.datetime(),
})

export type DrawView = z.infer<typeof drawViewSchema>
export type DrawMatch = z.infer<typeof drawMatchSchema>
