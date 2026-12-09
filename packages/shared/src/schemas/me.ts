import { z } from 'zod'
import { japLevelSchema } from './enums'

/** Profil du compte connecté (JAP, adjoint, admin de club). */
export const meSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string(),
  licence: z.string().nullable(),
  japLevel: japLevelSchema.nullable(),
  /** Équipe Padel JA : accès au back-office plateforme (PJA-78). */
  platformAdmin: z.boolean(),
  /** Session de support « en tant que » : id de l'admin plateforme, sinon null. */
  impersonatedBy: z.string().nullable().optional(),
})

export const updateMeSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    licence: z
      .string()
      .trim()
      .regex(/^\d{7,8}$/, 'La licence FFT compte 7 ou 8 chiffres')
      .nullable(),
    japLevel: japLevelSchema.nullable(),
  })
  .partial()

export type Me = z.infer<typeof meSchema>
export type UpdateMeInput = z.infer<typeof updateMeSchema>

// ---------- Espace joueur (PJA-65) ----------

export const myTournamentsSchema = z.object({
  /** Abonnement calendrier (.ics) : lien secret, à coller dans Google Agenda ou Apple Calendrier. */
  calendarUrl: z.string(),
  stats: z.object({
    tournaments: z.number().int(),
    played: z.number().int(),
    won: z.number().int(),
    categories: z.array(z.string()),
  }),
  tournaments: z.array(
    z.object({
      code: z.string(),
      name: z.string(),
      club: z.string(),
      startsOn: z.string(),
      endsOn: z.string(),
      event: z.string(),
      pair: z.string(),
      status: z.string(),
      upcoming: z.boolean(),
      convocationId: z.string().nullable(),
      matches: z.array(
        z.object({
          scheduledAt: z.string().nullable(),
          court: z.string().nullable(),
          opponent: z.string(),
          score: z.string(),
          won: z.boolean().nullable(),
        }),
      ),
    }),
  ),
})
export type MyTournaments = z.infer<typeof myTournamentsSchema>

// ---------- Statistiques de jeu (PJA-109) ----------

const tally = z.object({ won: z.number().int(), lost: z.number().int() })
const versus = z.object({
  licence: z.string(),
  name: z.string(),
  played: z.number().int(),
  won: z.number().int(),
})
export const myStatsSchema = z.object({
  matches: tally,
  sets: tally,
  games: tally,
  /** Série en cours : positive en victoires, négative en défaites. */
  streak: z.number().int(),
  bestStreak: z.number().int(),
  /** Cinq derniers matchs, du plus récent au plus ancien. */
  form: z.array(z.enum(['V', 'D'])),
  partners: z.array(versus),
  /** Joueurs affrontés : face-à-face. */
  opponents: z.array(versus),
  bestPartner: z.string().nullable(),
  /** Paire contre laquelle le joueur a le plus perdu. */
  toughest: z
    .object({ name: z.string(), played: z.number().int(), lost: z.number().int() })
    .nullable(),
  palmares: z.array(
    z.object({
      code: z.string(),
      tournament: z.string(),
      event: z.string(),
      startsOn: z.string(),
      place: z.number().int().nullable(),
      teams: z.number().int(),
    }),
  ),
})
export type MyStats = z.infer<typeof myStatsSchema>
