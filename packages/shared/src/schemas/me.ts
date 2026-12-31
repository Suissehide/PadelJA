import { z } from 'zod'
import { japLevelSchema, playerSexSchema } from './enums'
import { availabilitySlotsSchema, licenceSchema } from './registrations'

/** Profil du compte connecté (JAP, adjoint, admin de club). */
/** Espace choisi à la première connexion (« Tu viens pour… ») : jouer ou organiser. */
export const accountSpaceSchema = z.enum(['PLAYER', 'CLUB'])
export type AccountSpace = z.infer<typeof accountSpaceSchema>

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
  /** Clubs où le compte a un rôle (admin, JAP, adjoint) : 0 = joueur seulement, pas d'espace club. */
  clubs: z.number().int().default(0),
  /** Réponse à « Tu viens pour… » ; null : jamais posée (compte neuf ou antérieur). */
  chosenSpace: accountSpaceSchema.nullable().default(null),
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
    chosenSpace: accountSpaceSchema,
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
      /** Tournoi ou épreuve annulé par l'organisateur. */
      cancelled: z.boolean().default(false),
      /** Tournoi reporté : jeton du lien où confirmer la nouvelle date, null si rien à répondre. */
      postponeToken: z.string().nullable().default(null),
      convocationId: z.string().nullable(),
      /** Jeton du lien de gestion (/inscription/gerer/…) : modifier ses disponibilités, se désister. */
      manageToken: z.string().nullable().default(null),
      /** Parts de la paire (paiement par joueur), la mienne marquée. */
      shares: z
        .array(
          z.object({
            player: z.string(),
            mine: z.boolean(),
            priceCents: z.number().int(),
            remainingCents: z.number().int(),
            /** Jeton du lien de paiement de cette part (/inscription/payer/…). */
            payToken: z.string(),
          }),
        )
        .default([]),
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

// ---------- Profil joueur et partenaires favoris (espace joueur, 13/12/2026) ----------

export const playerProfileSchema = z.object({
  licence: z.string().nullable(),
  firstName: z.string(),
  lastName: z.string(),
  sex: playerSexSchema.nullable(),
  birthYear: z.number().int().nullable(),
  ranking: z.number().int().nullable(),
  clubName: z.string().nullable(),
  phone: z.string().nullable(),
  availabilitySlots: availabilitySlotsSchema,
  /** Les juges-arbitres retrouvent ce profil par la licence pour remplir une inscription. */
  shareWithClubs: z.boolean(),
})
export type PlayerProfile = z.infer<typeof playerProfileSchema>
/** Profil enregistré, ou à la première visite une proposition tirée du compte et des inscriptions. */
export const myPlayerProfileSchema = playerProfileSchema.extend({ saved: z.boolean() })
export type MyPlayerProfile = z.infer<typeof myPlayerProfileSchema>
/** Profil partagé retrouvé par un JA à partir de la licence (même forme que le carnet du club). */
export const sharedPlayerProfileSchema = z.object({
  licence: z.string(),
  lastName: z.string(),
  firstName: z.string(),
  sex: playerSexSchema,
  birthYear: z.number().int().nullable(),
  ranking: z.number().int().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
})

const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || null)
    .nullable()
    .default(null)

export const updatePlayerProfileSchema = z.object({
  licence: licenceSchema.nullable().default(null),
  firstName: z.string().trim().min(1).max(60),
  lastName: z.string().trim().min(1).max(60),
  sex: playerSexSchema.nullable().default(null),
  birthYear: z.number().int().min(1900).max(2100).nullable().default(null),
  ranking: z.number().int().positive().nullable().default(null),
  clubName: nullableText(80),
  phone: nullableText(20),
  availabilitySlots: availabilitySlotsSchema.default(null),
  shareWithClubs: z.boolean().default(true),
})
export type UpdatePlayerProfileInput = z.input<typeof updatePlayerProfileSchema>

export const favoritePartnerInputSchema = z.object({
  licence: licenceSchema,
  firstName: z.string().trim().min(1).max(60),
  lastName: z.string().trim().min(1).max(60),
  sex: playerSexSchema,
  birthYear: z.number().int().min(1900).max(2100).nullable().default(null),
  ranking: z.number().int().positive().nullable().default(null),
  email: z.email().nullable().default(null),
})
export const favoritePartnerSchema = favoritePartnerInputSchema.extend({
  id: z.string(),
  licence: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  birthYear: z.number().int().nullable(),
  ranking: z.number().int().nullable(),
  email: z.string().nullable(),
})
export type FavoritePartner = z.infer<typeof favoritePartnerSchema>
export type FavoritePartnerInput = z.input<typeof favoritePartnerInputSchema>

/** Paiements du joueur : ses parts réglées (en ligne ou sur place) et les remboursements. */
export const myPaymentsSchema = z.array(
  z.object({
    id: z.string(),
    at: z.string(),
    tournament: z.string(),
    code: z.string(),
    event: z.string(),
    /** Pour qui : « ma part », « part de X », « la paire ». */
    for: z.string(),
    amountCents: z.number().int(),
    refundedCents: z.number().int(),
    method: z.string(),
    status: z.string(),
  }),
)
export type MyPayments = z.infer<typeof myPaymentsSchema>
