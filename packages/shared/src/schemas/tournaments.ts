import { z } from 'zod'
import {
  ageGroupSchema,
  dataSourceSchema,
  genderSchema,
  matchFormatSchema,
  type TournamentStatus,
  tournamentStatusSchema,
} from './enums'
import { eventSchema, tournamentSchema } from './models'

// ---------- Cycle de vie ----------

/** Transitions autorisées : en avant, plus quelques retours (rouvrir les inscriptions, dépublier les tableaux). */
export const TOURNAMENT_TRANSITIONS: Record<TournamentStatus, readonly TournamentStatus[]> = {
  DRAFT: ['REGISTRATION_OPEN'],
  REGISTRATION_OPEN: ['REGISTRATION_CLOSED', 'DRAFT'],
  REGISTRATION_CLOSED: ['DRAWS_PUBLISHED', 'REGISTRATION_OPEN'],
  DRAWS_PUBLISHED: ['IN_PROGRESS', 'REGISTRATION_CLOSED'],
  IN_PROGRESS: ['FINISHED'],
  FINISHED: ['EXPORTED', 'IN_PROGRESS'],
  EXPORTED: ['ARCHIVED'],
  ARCHIVED: [],
  // Sans retour : les inscrits sont désistés et remboursés
  CANCELLED: [],
}

export const STATUS_LABEL: Record<TournamentStatus, string> = {
  DRAFT: 'Brouillon',
  REGISTRATION_OPEN: 'Inscriptions ouvertes',
  REGISTRATION_CLOSED: 'Inscriptions closes',
  DRAWS_PUBLISHED: 'Tableaux publiés',
  IN_PROGRESS: 'En cours',
  FINISHED: 'Terminé',
  EXPORTED: 'Exporté vers MOJA',
  ARCHIVED: 'Archivé',
  CANCELLED: 'Annulé',
}

export const canTransition = (from: TournamentStatus, to: TournamentStatus) =>
  TOURNAMENT_TRANSITIONS[from].includes(to)

/** Les épreuves se modifient tant que les tableaux ne sont pas publiés. */
export const canEditEvents = (status: TournamentStatus) =>
  status === 'DRAFT' || status === 'REGISTRATION_OPEN' || status === 'REGISTRATION_CLOSED'

/** Les infos du tournoi (nom, dates, pistes, horaires) se modifient jusqu'à la fin du tournoi. */
export const canEditTournament = (status: TournamentStatus) =>
  status !== 'FINISHED' && status !== 'EXPORTED' && status !== 'ARCHIVED' && status !== 'CANCELLED'

/** Annulation (PJA-125) : du premier jour des inscriptions à la fin des matchs. Un brouillon se supprime. */
export const CANCELLABLE = [
  'REGISTRATION_OPEN',
  'REGISTRATION_CLOSED',
  'DRAWS_PUBLISHED',
  'IN_PROGRESS',
] as const satisfies readonly TournamentStatus[]
export const canCancelTournament = (status: TournamentStatus) =>
  (CANCELLABLE as readonly TournamentStatus[]).includes(status)

/** Report : tant qu'aucun match n'a commencé. */
export const POSTPONABLE = [
  'REGISTRATION_OPEN',
  'REGISTRATION_CLOSED',
  'DRAWS_PUBLISHED',
] as const satisfies readonly TournamentStatus[]
export const canPostponeTournament = (status: TournamentStatus) =>
  (POSTPONABLE as readonly TournamentStatus[]).includes(status)

// ---------- Saisie ----------

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Heure au format HH:MM')
const isoDate = z.iso.date()

const eventFields = z.object({
  category: z.string().regex(/^P\d+$/, 'Catégorie FFT (P25, P100…)'),
  gender: genderSchema,
  ageGroup: ageGroupSchema,
  matchFormat: matchFormatSchema,
  maxTeams: z.number().int().min(4).max(128),
  blockedSpots: z.number().int().min(0).max(64),
  priceCents: z.number().int().min(0).max(100_000),
})
export const eventInputSchema = eventFields.extend({
  ageGroup: eventFields.shape.ageGroup.default('SENIOR'),
  blockedSpots: eventFields.shape.blockedSpots.default(0),
  priceCents: eventFields.shape.priceCents.default(0),
  /** Formule choisie dès la création (récap de « Nouveau tournoi ») ; absente = à choisir ensuite. */
  drawFormat: z.string().max(60).nullable().optional(),
})
// Sans valeurs par défaut : un PATCH partiel ne remet pas à zéro les places bloquées, le prix ou l'âge
export const updateEventSchema = eventFields.partial().extend({
  /** Formule choisie (identifiant de la suggestion : TMC-16, POOLS_TMC-4+4…). */
  drawFormat: z.string().max(60).nullable().optional(),
  /** Date limite des inscriptions en ligne ; null = jusqu'à la clôture du tournoi. */
  registrationClosesAt: z.iso.datetime().nullable().optional(),
  minPairWeight: z.number().int().positive().nullable().optional(),
  waitlistOrder: z.enum(['DATE', 'WEIGHT']).optional(),
  offerHours: z.number().int().min(0).max(168).optional(),
  /** Cut (PJA-103) : paires retenues au poids à cette date ; null = pas de cut. */
  cutAt: z.iso.datetime().nullable().optional(),
})

const tournamentFields = {
  name: z.string().trim().min(1).max(120),
  homologationNumber: z.string().trim().max(40).nullable().optional(),
  startsOn: isoDate,
  endsOn: isoDate,
  courtIds: z.array(z.string()).max(30),
  dayStartsAt: hhmm.default('09:00'),
  dayEndsAt: hhmm.default('22:00'),
}
const datesInOrder = (v: { startsOn?: string; endsOn?: string }) =>
  !v.startsOn || !v.endsOn || v.startsOn <= v.endsOn

/** Assistant de création : tournoi, épreuves, pistes et horaires en une requête. */
export const createTournamentSchema = z
  .object({
    ...tournamentFields,
    events: z.array(eventInputSchema).min(1).max(12),
    /** Tournoi créé depuis une source de données (fichier MOJA, extension) : origine tracée (PJA-83). */
    origin: z
      .object({
        source: dataSourceSchema.exclude(['ONLINE']),
        sourceUrl: z.string().max(500).nullable(),
      })
      .optional(),
  })
  .refine(datesInOrder, { message: 'La fin précède le début', path: ['endsOn'] })

export const updateTournamentSchema = z
  .object(tournamentFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Rien à modifier')
  .refine(datesInOrder, { message: 'La fin précède le début', path: ['endsOn'] })

export const changeStatusSchema = z.object({ status: tournamentStatusSchema })

/** Duplication : même format, nouvelle date de début (les autres dates suivent). */
export const duplicateTournamentSchema = z.object({
  startsOn: isoDate,
  name: z.string().trim().min(1).max(120).optional(),
})

// ---------- Réponses ----------

export const tournamentDetailSchema = tournamentSchema.extend({
  events: z.array(eventSchema),
  courtIds: z.array(z.string()),
})

export const tournamentLogSchema = z.object({
  id: z.string(),
  action: z.string(),
  details: z.unknown().nullable(),
  userName: z.string().nullable(),
  createdAt: z.iso.datetime(),
})

export type EventInput = z.infer<typeof eventInputSchema>
export type UpdateEventInput = z.infer<typeof updateEventSchema>
export type CreateTournamentInput = z.infer<typeof createTournamentSchema>
export type UpdateTournamentInput = z.infer<typeof updateTournamentSchema>
export type DuplicateTournamentInput = z.infer<typeof duplicateTournamentSchema>
export type TournamentDetail = z.infer<typeof tournamentDetailSchema>
export type TournamentLog = z.infer<typeof tournamentLogSchema>

/** Arbitres d'un tournoi (PJA-42) : le JAP principal invite et retire ses adjoints. */
export const refereeSchema = z.object({
  userId: z.string(),
  name: z.string(),
  email: z.string(),
  role: z.enum(['JAP', 'ASSISTANT']),
})
export const refereesViewSchema = z.object({
  referees: z.array(refereeSchema),
  invitations: z.array(
    z.object({ id: z.string(), email: z.string(), expiresAt: z.iso.datetime() }),
  ),
})
export const inviteRefereeSchema = z.object({
  email: z.email().transform((e) => e.toLowerCase()),
})
export type Referee = z.infer<typeof refereeSchema>
export type RefereesView = z.infer<typeof refereesViewSchema>
