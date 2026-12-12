import { z } from 'zod'
import { matchStatusSchema } from './enums'
import { matchScoreSchema } from './models'

export const generatePoolsSchema = z.object({
  /**
   * Serpentin (placement imposé), répartition par rang (tirage par groupe), tirage au sort (une tête de
   * série par poule, le reste tiré) ou placement manuel (`pools`, ids d'inscription par poule).
   */
  method: z.enum(['serpentine', 'byRank', 'draw', 'manual']).default('serpentine'),
  pools: z.array(z.array(z.string()).min(2)).optional(),
})

const poolTeamSchema = z.object({
  registrationId: z.string(),
  teamId: z.string(),
  label: z.string(),
  weight: z.number().int().nullable(),
  seed: z.number().int().nullable(),
})

export const poolsViewSchema = z.object({
  stageId: z.string(),
  /** Format de match FFT de l'épreuve (contrôle du score à la saisie). */
  matchFormat: z.string(),
  seed: z.string(),
  method: z.string(),
  pools: z.array(
    z.object({
      name: z.string(),
      teams: z.array(poolTeamSchema),
      matches: z.array(
        z.object({
          id: z.string(),
          round: z.number().int(),
          teamAId: z.string(),
          teamBId: z.string(),
          status: matchStatusSchema,
          score: matchScoreSchema.nullable(),
          winnerId: z.string().nullable(),
          walkover: z.string().nullable(),
          version: z.number().int(),
          /** Créneau et piste au planning, s'ils sont fixés. */
          scheduledAt: z.string().nullable().optional(),
          court: z.string().nullable().optional(),
        }),
      ),
      standings: z.array(
        z.object({
          teamId: z.string(),
          rank: z.number().int(),
          points: z.number().int(),
          played: z.number().int(),
          won: z.number().int(),
          setDiff: z.number().int(),
          gameDiff: z.number().int(),
          drawn: z.boolean(),
        }),
      ),
    }),
  ),
})

export type PoolsView = z.infer<typeof poolsViewSchema>
