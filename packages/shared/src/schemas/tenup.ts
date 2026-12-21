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

/** Seuil de coupure automatique (PJA-86) : plus de 20 % de fiches en échec sur un passage. */
export const TENUP_FAILURE_THRESHOLD = 0.2
/** Fiches lues avant d'appliquer le seuil : quelques échecs isolés ne coupent pas le connecteur. */
export const TENUP_MIN_SAMPLE = 5

/** État du connecteur Ten'Up pour le back-office plateforme (PJA-86). */
export const tenupConnectorSchema = z.object({
  /** TENUP_CONNECTOR_ENABLED : sans lui, le connecteur ne tourne jamais. */
  configured: z.boolean(),
  /** Configuré et non coupé : passages nocturnes et départ « Coller le lien Ten'Up » proposés. */
  active: z.boolean(),
  cut: z
    .object({
      reason: z.enum(['AUTO', 'MANUAL']),
      at: z.string(),
      by: z.string().nullable(),
    })
    .nullable(),
  lastRun: z
    .object({
      startedAt: z.string(),
      endedAt: z.string().nullable(),
      requests: z.number().int(),
      checked: z.number().int(),
      failed: z.number().int(),
      saved: z.number().int(),
      failureRate: z.number(),
    })
    .nullable(),
  /** Échantillon des fiches en échec du dernier passage : adresse publique et raison. */
  failures: z.array(z.object({ url: z.string(), reason: z.string() })),
  threshold: z.number(),
})
export type TenupConnector = z.infer<typeof tenupConnectorSchema>

/** Coupure ou remise en marche manuelle depuis le back-office (effective au passage suivant). */
export const tenupConnectorUpdateSchema = z.object({ active: z.boolean() })
