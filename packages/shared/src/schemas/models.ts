import { z } from 'zod'
import {
  ageGroupSchema,
  dataSourceSchema,
  genderSchema,
  matchFormatSchema,
  matchStatusSchema,
  playerSexSchema,
  registrationStatusSchema,
  tournamentStatusSchema,
} from './enums'
import { MAP_LIMITS } from './mapGrid'

const isoDate = z.iso.date()

export const courtSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(40),
  position: z.number().int().min(0),
  indoor: z.boolean(),
  lighting: z.boolean(),
  isCentral: z.boolean(),
  active: z.boolean(),
  /** Piste fermée jusqu'à cette date incluse (null = jusqu'à nouvel ordre, ou piste ouverte). */
  closedUntil: isoDate.nullable(),
  /** Motif de la fermeture, vu de l'équipe du club. */
  closedReason: z.string().max(120).nullable(),
  /** Plan du club : grille de 12 × 8 cases par défaut, une piste en occupe 4 × 2 (ou 2 × 4 verticale). */
  mapX: z
    .number()
    .int()
    .min(0)
    .max(MAP_LIMITS.cols.max - 1)
    .nullable(),
  mapY: z
    .number()
    .int()
    .min(0)
    .max(MAP_LIMITS.rows.max - 1)
    .nullable(),
  mapVertical: z.boolean(),
})

export const clubSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(120),
  address: z.string().nullable(),
  city: z.string().nullable(),
  logoUrl: z.string().nullable(),
  color: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .nullable(),
  openingHours: z.string().nullable(),
  subdomain: z.string().nullable().optional(),
  customDomain: z.string().nullable().optional(),
  hidePoweredBy: z.boolean().optional(),
  monthlyReport: z.boolean().optional(),
  /** Club pas encore sur Padel JA, tenu par un JA (PJA-134). */
  provisional: z.boolean().optional(),
})

export const tournamentSchema = z.object({
  id: z.string(),
  // Réponse : chaîne simple (le schéma de saisie normalise, il ne se ré-encode pas)
  code: z.string(),
  clubId: z.string(),
  name: z.string().min(1).max(120),
  homologationNumber: z.string().nullable(),
  startsOn: isoDate,
  endsOn: isoDate,
  status: tournamentStatusSchema,
  source: dataSourceSchema,
  // Version des règles FFT figée sur le tournoi (@padelja/fft-rules).
  rulesVersion: z.string(),
  dayStartsAt: z.string(),
  dayEndsAt: z.string(),
  /** Tournoi reporté : date prévue avant le dernier report. */
  postponedFrom: isoDate.nullable(),
})

export const eventSchema = z.object({
  id: z.string(),
  tournamentId: z.string(),
  category: z.string(),
  gender: genderSchema,
  ageGroup: ageGroupSchema,
  matchFormat: matchFormatSchema,
  drawFormat: z.string().nullable(),
  maxTeams: z.number().int().min(2).max(128),
  blockedSpots: z.number().int().min(0),
  priceCents: z.number().int().min(0),
  /** Date limite des inscriptions en ligne (ISO), null = jusqu'à la clôture du tournoi. */
  registrationClosesAt: z.string().nullable(),
  minPairWeight: z.number().int().nullable(),
  waitlistOrder: z.enum(['DATE', 'WEIGHT']),
  offerHours: z.number().int(),
  cutAt: z.string().nullable(),
  cutDoneAt: z.string().nullable(),
  /** Épreuve annulée : paires désistées et remboursées. */
  cancelledAt: z.string().nullable(),
})

export const playerSchema = z.object({
  id: z.string(),
  licence: z.string().regex(/^\d{7,8}$/),
  firstName: z.string(),
  lastName: z.string(),
  sex: playerSexSchema,
  birthYear: z.number().int().min(1900).max(2100).nullable(),
  ranking: z.number().int().positive().nullable(),
  points: z.number().int().min(0).nullable(),
  source: dataSourceSchema,
})

export const registrationSchema = z.object({
  id: z.string(),
  eventId: z.string(),
  teamId: z.string(),
  status: registrationStatusSchema,
  weight: z.number().int().nullable(),
  seed: z.number().int().positive().nullable(),
  wildcardNumber: z.number().int().positive().nullable(),
  source: dataSourceSchema,
})

/** Un set : jeux de chaque paire, et points du jeu décisif s'il y en a eu un. */
export const setScoreSchema = z.object({
  a: z.number().int().min(0).max(99),
  b: z.number().int().min(0).max(99),
  tbA: z.number().int().min(0).optional(),
  tbB: z.number().int().min(0).optional(),
})
export const matchScoreSchema = z.array(setScoreSchema).max(5)

export const matchSchema = z.object({
  id: z.string(),
  stageId: z.string(),
  round: z.number().int().min(1),
  order: z.number().int().min(0),
  teamAId: z.string().nullable(),
  teamBId: z.string().nullable(),
  courtId: z.string().nullable(),
  status: matchStatusSchema,
  score: matchScoreSchema.nullable(),
  winnerId: z.string().nullable(),
  version: z.number().int().min(0),
})

export type Court = z.infer<typeof courtSchema>
export type Club = z.infer<typeof clubSchema>
export type Tournament = z.infer<typeof tournamentSchema>
export type TournamentEvent = z.infer<typeof eventSchema>
export type Player = z.infer<typeof playerSchema>
export type Registration = z.infer<typeof registrationSchema>
export type SetScore = z.infer<typeof setScoreSchema>
export type MatchScore = z.infer<typeof matchScoreSchema>
export type Match = z.infer<typeof matchSchema>

/** Vue publique d'un tournoi (page /t/[code]) : aucune donnée réservée aux arbitres. */
export const publicTournamentSchema = tournamentSchema
  .pick({ code: true, name: true, startsOn: true, endsOn: true, status: true, postponedFrom: true })
  .extend({ clubName: z.string() })

export type PublicTournament = z.infer<typeof publicTournamentSchema>
