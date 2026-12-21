import { z } from 'zod'

/**
 * Fiche Ten'Up d'un tournoi homologué (PJA-85) : seules données gardées, aucune donnée de joueur
 * ni de juge-arbitre. Le n° d'homologation n'y est pas lu.
 */
export const tenupTournamentSchema = z
  .object({
    name: z.string().min(1).max(200),
    startsOn: z.iso.date(),
    endsOn: z.iso.date(),
    club: z.string().max(200),
    city: z.string().max(120),
    events: z.array(
      z.object({
        category: z.string().regex(/^P\d+$/),
        gender: z.enum(['MEN', 'WOMEN', 'MIXED']),
        /** Plafond de paires annoncé sur la fiche (absent si non renseigné). */
        maxTeams: z.number().int().min(4).max(128).nullable().default(null),
        /** Tarif par joueur (adulte), en centimes. */
        priceCents: z.number().int().min(0).max(100_000).nullable().default(null),
      }),
    ),
    registrationClosesAt: z.iso.date().nullable(),
  })
  .strict()
export type TenupTournament = z.infer<typeof tenupTournamentSchema>

/** Fiche lue à la demande, avec son adresse normalisée (gardée comme origine du tournoi). */
export const tenupFicheSchema = tenupTournamentSchema.extend({ sourceUrl: z.string() })
export type TenupFiche = z.infer<typeof tenupFicheSchema>

/** Le départ « Coller le lien Ten'Up » n'existe que si le connecteur est activé. */
export const tenupStatusSchema = z.object({ enabled: z.boolean() })

export const tenupLookupQuerySchema = z.object({ url: z.string().trim().min(1).max(500) })
