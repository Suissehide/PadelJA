import { z } from 'zod'

// ---------- Animations du club (PJA-74) ----------

export const ANIMATION_FORMATS = ['AMERICANO', 'MEXICANO', 'MIX', 'MONTANTE'] as const
export const ANIMATION_FORMAT_LABELS: Record<(typeof ANIMATION_FORMATS)[number], string> = {
  AMERICANO: 'Americano',
  MEXICANO: 'Mexicano',
  MIX: 'Mix americano / mexicano',
  MONTANTE: 'Montante-descendante',
}

export const animationInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  format: z.enum(ANIMATION_FORMATS),
  teams: z.boolean(),
  courts: z.number().int().min(1).max(20),
  mixRounds: z.number().int().min(1).max(20).default(3),
  roundMinutes: z.number().int().min(3).max(90).default(15),
  /** Un nom par joueur, ou par équipe en mode équipes (« Léa / Max »). */
  names: z.array(z.string().trim().min(1).max(60)).min(2).max(80),
})

const matchSchema = z.object({
  court: z.number().int(),
  a: z.array(z.string()),
  b: z.array(z.string()),
  scoreA: z.number().int().nullable(),
  scoreB: z.number().int().nullable(),
})
export const animationSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  date: z.string(),
  format: z.enum(ANIMATION_FORMATS),
  teams: z.boolean(),
  courts: z.number().int(),
  mixRounds: z.number().int(),
  roundMinutes: z.number().int(),
  finished: z.boolean(),
  units: z.array(z.object({ id: z.string(), name: z.string() })),
  rounds: z.array(
    z.object({ matches: z.array(matchSchema), bye: z.array(z.string()), startedAt: z.string() }),
  ),
  standings: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      points: z.number().int(),
      played: z.number().int(),
      wins: z.number().int(),
    }),
  ),
})
export const animationListSchema = z.array(
  animationSchema
    .pick({
      id: true,
      code: true,
      name: true,
      date: true,
      format: true,
      finished: true,
      teams: true,
      courts: true,
    })
    .extend({
      /** Joueurs (ou équipes en mode équipes) inscrits. */
      size: z.number().int(),
    }),
)
export const animationScoreSchema = z.object({
  round: z.number().int().min(0),
  court: z.number().int().min(1),
  scoreA: z.number().int().min(0).max(99),
  scoreB: z.number().int().min(0).max(99),
})

export type AnimationInput = z.infer<typeof animationInputSchema>
export type Animation = z.infer<typeof animationSchema>
