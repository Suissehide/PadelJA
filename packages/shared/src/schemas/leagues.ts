import { z } from 'zod'

// ---------- Ligues du club (PJA-75, règles PJA-115) ----------

export const LEAGUE_SCORINGS = ['CLASSIC', 'WIN', 'BONUS', 'SETS'] as const
export const LEAGUE_SCORING_LABELS: Record<(typeof LEAGUE_SCORINGS)[number], string> = {
  CLASSIC: 'Victoire 3, défaite 1, forfait 0',
  WIN: 'Victoire seule (1 point)',
  BONUS: 'Victoire 3 + 1 si victoire nette, défaite 1',
  SETS: '1 point par set gagné',
}
/** Fin de saison : manuelle, au premier qui atteint N points, ou quand chaque équipe a joué N matchs. */
export const leagueEndRuleSchema = z.object({
  kind: z.enum(['MANUAL', 'POINTS', 'MATCHES']),
  value: z.number().int().min(1).max(500).optional(),
})

const setSchema = z.object({ a: z.number().int().min(0).max(7), b: z.number().int().min(0).max(7) })
export const leagueSetsSchema = z.array(setSchema).min(1).max(3)

export const leagueInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  level: z.string().trim().max(40).default(''),
  startsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  weeks: z.number().int().min(1).max(60),
  teams: z
    .array(z.object({ name: z.string().trim().min(1).max(60), email: z.email().nullable() }))
    .min(2)
    .max(30),
  /** Aller simple (1) ou aller-retour (2) : remplace `weeks` par le nombre de journées nécessaire (PJA-115). */
  rounds: z.union([z.literal(1), z.literal(2)]).optional(),
  /** Semaines de trêve : dates de journée sautées. */
  breaks: z
    .array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
    .max(30)
    .default([]),
  scoring: z.enum(LEAGUE_SCORINGS).default('CLASSIC'),
  endRule: leagueEndRuleSchema.default({ kind: 'MANUAL' }),
})

const leagueMatchSchema = z.object({
  id: z.string(),
  week: z.number().int(),
  date: z.string(),
  a: z.string(),
  b: z.string(),
  sets: leagueSetsSchema.nullable(),
  forfeit: z.string().nullable(),
  /** Report du match à une autre date que celle de sa journée. */
  postponedTo: z.string().nullable().optional(),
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
  gamesWon: z.number().int(),
})
export const publicLeagueSchema = z.object({
  code: z.string(),
  name: z.string(),
  level: z.string(),
  club: z.string(),
  startsOn: z.string(),
  weeks: z.number().int(),
  breaks: z.array(z.string()),
  scoring: z.enum(LEAGUE_SCORINGS),
  endRule: leagueEndRuleSchema,
  /** Saison close : plus de saisie de résultat. */
  closed: z.boolean(),
  teams: z.array(z.object({ id: z.string(), name: z.string(), withdrawn: z.boolean() })),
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
    /** Nombre de journées et dernière journée commencée (0 avant la 1re). */
    weeks: z.number().int(),
    currentWeek: z.number().int(),
    /** Équipes en lice (retraits exclus). */
    teams: z.number().int(),
    /** Date du prochain match pas encore joué, null s'il n'y en a plus. */
    nextDate: z.string().nullable(),
    closed: z.boolean(),
    /** Équipe en tête du classement. */
    leader: z.string().nullable(),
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
export const leagueDateSchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
})
export const leagueStatusSchema = z.object({ closed: z.boolean() })
