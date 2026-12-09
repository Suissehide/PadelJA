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
  /** Motif d'un W.O., abandon ou disqualification. */
  walkover: z.string().nullable(),
  version: z.number().int(),
})

export const drawViewSchema = z.object({
  stageId: z.string(),
  /** Format de match FFT de l'épreuve (contrôle du score à la saisie). */
  matchFormat: z.string(),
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

const operation = { version: z.number().int().min(0), operationId: z.string().min(8).max(64) }

/** W.O., abandon (score partiel conservé) ou disqualification sur un match. */
export const walkoverSchema = z.object({
  ...operation,
  winner: z.enum(['a', 'b']),
  kind: z.enum(['WALKOVER', 'RETIREMENT', 'DISQUALIFIED']),
  justified: z.boolean(),
  reason: z.string().trim().max(200).optional(),
  partialScore: matchScoreSchema.optional(),
})
/** Match non disputé (météo, incident) ou annulation d'un résultat / W.O. : retour à « à jouer ». */
export const matchOperationSchema = z.object(operation)

/** Lancement d'un match sur une piste. */
export const startMatchSchema = z.object({
  ...operation,
  courtId: z.string(),
  /** Lancement confirmé malgré un repos FFT insuffisant : motif tracé dans le journal. */
  underRest: z.string().max(200).optional(),
})

/** Forfait d'une paire pour la suite de l'épreuve. */
export const forfeitSchema = z.object({
  teamId: z.string(),
  justified: z.boolean(),
  reason: z.string().trim().max(200).optional(),
})
export const forfeitResultSchema = z.object({ walkovers: z.number().int() })

export const WALKOVER_KIND_LABEL = {
  WALKOVER: 'W.O.',
  RETIREMENT: 'Abandon',
  DISQUALIFIED: 'Disqualification',
} as const

export const rankingRowSchema = z.object({
  teamId: z.string(),
  from: z.number().int(),
  to: z.number().int(),
  points: z.number().int(),
  status: z.string(),
  players: z.array(
    z.object({
      licence: z.string(),
      lastName: z.string(),
      firstName: z.string(),
      birthYear: z.number().int().nullable(),
      hideName: z.boolean(),
    }),
  ),
})
export const tournamentRankingSchema = z.object({
  events: z.array(
    z.object({
      eventId: z.string(),
      label: z.string(),
      pairs: z.number().int(),
      rows: z.array(rankingRowSchema),
      /** Contrôles bloquants avant l'export. */
      problems: z.array(z.string()),
    }),
  ),
  exportedAt: z.iso.datetime().nullable(),
})
export const rankingExportSchema = z.object({ fileName: z.string(), content: z.string() })

export type TournamentRanking = z.infer<typeof tournamentRankingSchema>
