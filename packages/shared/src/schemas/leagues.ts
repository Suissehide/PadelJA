import { z } from 'zod'

// ---------- Ligues du club (PJA-75) ----------

const setSchema = z.object({ a: z.number().int().min(0).max(7), b: z.number().int().min(0).max(7) })
export const leagueSetsSchema = z.array(setSchema).min(1).max(3)

export const leagueInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  level: z.string().trim().max(40).default(''),
  startsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  weeks: z.number().int().min(1).max(30),
  teams: z
    .array(z.object({ name: z.string().trim().min(1).max(60), email: z.email().nullable() }))
    .min(2)
    .max(30),
})

const leagueMatchSchema = z.object({
  id: z.string(),
  week: z.number().int(),
  date: z.string(),
  a: z.string(),
  b: z.string(),
  sets: leagueSetsSchema.nullable(),
  forfeit: z.string().nullable(),
  /** Résultat saisi par une équipe, en attente de confirmation par l'autre. */
  proposal: z.object({ sets: leagueSetsSchema, by: z.string() }).nullable(),
})
const standingSchema = z.object({
  id: z.string(),
  name: z.string(),
  played: z.number().int(),
  wins: z.number().int(),
  losses: z.number().int(),
  points: z.number().int(),
  setDiff: z.number().int(),
  gameDiff: z.number().int(),
})
export const publicLeagueSchema = z.object({
  code: z.string(),
  name: z.string(),
  level: z.string(),
  club: z.string(),
  startsOn: z.string(),
  weeks: z.number().int(),
  teams: z.array(z.object({ id: z.string(), name: z.string() })),
  matches: z.array(leagueMatchSchema),
  standings: z.array(standingSchema),
  /** Équipe du lien personnel (?equipe=jeton), sinon null. */
  me: z.string().nullable(),
})
export const leagueSchema = publicLeagueSchema.extend({
  id: z.string(),
  /** Liens personnels de saisie des résultats, à envoyer à chaque équipe. */
  links: z.array(z.object({ id: z.string(), email: z.string().nullable(), url: z.string() })),
})
export const leagueListSchema = z.array(
  z.object({
    id: z.string(),
    code: z.string(),
    name: z.string(),
    level: z.string(),
    startsOn: z.string(),
  }),
)
export const leagueResultSchema = z.object({
  token: z.string(),
  matchId: z.string(),
  sets: leagueSetsSchema,
})
export const leagueMatchUpdateSchema = z.object({
  sets: leagueSetsSchema.nullable(),
  forfeit: z.string().nullable(),
})
export const leagueResultOutcomeSchema = z.object({ status: z.enum(['PROPOSED', 'CONFIRMED']) })

export type League = z.infer<typeof leagueSchema>
export type PublicLeague = z.infer<typeof publicLeagueSchema>
export type LeagueInput = z.infer<typeof leagueInputSchema>
