import { z } from 'zod'

/** Circuits multi-clubs (PJA-98). */
export const circuitInputSchema = z.object({
  name: z.string().trim().min(2).max(80),
  /** Points par place : 1re, 2e, 3e… */
  scale: z.array(z.number().int().min(0).max(10_000)).min(1).max(64),
  participation: z.number().int().min(0).max(1000).default(5),
  qualifiers: z.number().int().min(1).max(64).default(8),
})
export const circuitStageInputSchema = z.object({ code: z.string().trim().min(4).max(12) })

export const circuitSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  clubName: z.string(),
  scale: z.array(z.number().int()),
  participation: z.number().int(),
  qualifiers: z.number().int(),
  stages: z.array(
    z.object({
      tournamentId: z.string(),
      code: z.string(),
      name: z.string(),
      clubName: z.string(),
      city: z.string().nullable(),
      startsOn: z.string(),
      /** Étape comptée : tournoi terminé. */
      done: z.boolean(),
    }),
  ),
  /** Classement individuel par genre d'épreuve (Messieurs, Dames, Mixte). */
  standings: z.array(
    z.object({
      label: z.string(),
      rows: z.array(
        z.object({
          rank: z.number().int(),
          name: z.string(),
          points: z.number().int(),
          stages: z.number().int(),
          qualified: z.boolean(),
        }),
      ),
    }),
  ),
})
export type Circuit = z.infer<typeof circuitSchema>
export const circuitListSchema = z.array(
  z.object({
    id: z.string(),
    code: z.string(),
    name: z.string(),
    stages: z.number().int(),
    /** Étapes terminées (tournoi fini). */
    played: z.number().int(),
    qualifiers: z.number().int(),
  }),
)
