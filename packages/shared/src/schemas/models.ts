import { z } from 'zod'
import {
  dataSourceSchema,
  genderSchema,
  matchStatusSchema,
  playerSexSchema,
  registrationStatusSchema,
  tournamentStatusSchema,
} from './enums'

const isoDate = z.iso.date()

export const courtSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(40),
  position: z.number().int().min(0),
  indoor: z.boolean(),
  lighting: z.boolean(),
  isCentral: z.boolean(),
  active: z.boolean(),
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
})

export const eventSchema = z.object({
  id: z.string(),
  tournamentId: z.string(),
  category: z.string(),
  gender: genderSchema,
  ageGroup: z.string(),
  matchFormat: z.string(),
  drawFormat: z.string(),
  maxTeams: z.number().int().min(2).max(128),
  priceCents: z.number().int().min(0),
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

/** Modification d'un tournoi par son JAP (champs facultatifs, au moins un). */
export const updateTournamentSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    homologationNumber: z.string().trim().max(40).nullable(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Rien à modifier')

/** Vue publique d'un tournoi (page /t/[code]) : aucune donnée réservée aux arbitres. */
export const publicTournamentSchema = tournamentSchema
  .pick({ code: true, name: true, startsOn: true, endsOn: true, status: true })
  .extend({ clubName: z.string() })

export type UpdateTournamentInput = z.infer<typeof updateTournamentSchema>
export type PublicTournament = z.infer<typeof publicTournamentSchema>
