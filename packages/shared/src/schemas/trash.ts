import { z } from 'zod'
import { tournamentStatusSchema } from './enums'
import { tournamentSearchResultSchema } from './registrations'
import { tournamentLogSchema } from './tournaments'

// ---------- Corbeille des tournois ----------

/** Jours pendant lesquels un tournoi supprimé reste récupérable, avant effacement. */
export const TRASH_DAYS = 30

export const deleteTournamentSchema = z.object({
  /** Motif montré aux joueurs sur la page « tournoi annulé ». */
  reason: z.string().trim().min(3).max(200),
})

export const trashItemSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  startsOn: z.iso.date(),
  /** Statut au moment de la suppression (brouillon jamais publié : page « introuvable »). */
  status: tournamentStatusSchema,
  deletedAt: z.iso.datetime(),
  deletedBy: z.string().nullable(),
  reason: z.string().nullable(),
  /** Date de l'effacement définitif. */
  purgeAt: z.iso.datetime(),
  /** Paires inscrites au moment de la suppression, désistées et remboursées. */
  pairs: z.number().int(),
  /** Paiements remboursés à la suppression. */
  refunded: z.number().int(),
})
export const trashListSchema = z.array(trashItemSchema)

/** Tournoi supprimé ouvert par son lien : lecture seule pour qui peut le restaurer. */
export const deletedTournamentSchema = trashItemSchema.extend({
  clubId: z.string(),
  clubName: z.string(),
  /** Admin du club ou JAP principal ; l'adjoint demande la restauration. */
  canRestore: z.boolean(),
  endsOn: z.iso.date(),
  teams: z.array(
    z.object({
      id: z.string(),
      names: z.string(),
      event: z.string(),
      /** Montant rendu, en centimes. */
      refundedCents: z.number().int(),
    }),
  ),
  log: z.array(tournamentLogSchema),
})

export const restoreRequestSchema = z.object({
  message: z.string().trim().max(500).default(''),
})

/** État d'un code ouvert par un joueur : la page dit pourquoi le tournoi ne s'affiche pas. */
export const publicTournamentStateSchema = z.discriminatedUnion('state', [
  z.object({ state: z.literal('OK'), code: z.string() }),
  z.object({
    state: z.literal('NOT_FOUND'),
    /** Code saisi, normalisé (majuscules, sans espace). */
    code: z.string(),
    /** Tournoi publié dont le code ne diffère que d'un caractère. */
    suggestion: z
      .object({
        code: z.string(),
        name: z.string(),
        clubName: z.string(),
        startsOn: z.iso.date(),
      })
      .nullable(),
  }),
  z.object({
    state: z.literal('CANCELLED'),
    code: z.string(),
    name: z.string(),
    clubId: z.string(),
    clubName: z.string(),
    clubLogoUrl: z.string().nullable(),
    cancelledAt: z.iso.datetime(),
    reason: z.string().nullable(),
    /** Des paires avaient payé en ligne : remboursées automatiquement, frais compris. */
    refunded: z.boolean(),
    others: tournamentSearchResultSchema,
  }),
])

export type TrashItem = z.infer<typeof trashItemSchema>
export type DeletedTournament = z.infer<typeof deletedTournamentSchema>
export type PublicTournamentState = z.infer<typeof publicTournamentStateSchema>
