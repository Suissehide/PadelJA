import { z } from 'zod'

// Miroir des enums Prisma (apps/api/prisma/schema.prisma) : l'app et l'API parlent le même vocabulaire.

export const dataSourceSchema = z.enum(['MANUAL', 'MOJA', 'TENUP', 'ONLINE', 'EXTENSION'])
export const clubRoleSchema = z.enum(['ADMIN', 'JAP', 'ASSISTANT'])
export const refereeRoleSchema = z.enum(['JAP', 'ASSISTANT'])
export const tournamentStatusSchema = z.enum([
  'DRAFT',
  'REGISTRATION_OPEN',
  'REGISTRATION_CLOSED',
  'DRAWS_PUBLISHED',
  'IN_PROGRESS',
  'FINISHED',
  'EXPORTED',
  'ARCHIVED',
  'CANCELLED',
])
export const genderSchema = z.enum(['MEN', 'WOMEN', 'MIXED'])
export const playerSexSchema = z.enum(['M', 'F'])
export const registrationStatusSchema = z.enum([
  'CONFIRMED',
  'QUALIFYING',
  'WAITLIST',
  'WITHDRAWN',
  'WILDCARD',
  'PENDING_VALIDATION',
  'SOLO',
])
export const stageTypeSchema = z.enum(['POOL', 'BRACKET', 'QUALIFYING', 'CONSOLATION'])
export const matchStatusSchema = z.enum([
  'PENDING',
  'READY',
  'CALLED',
  'IN_PROGRESS',
  'FINISHED',
  'WALKOVER',
  'NOT_PLAYED',
])

export type DataSource = z.infer<typeof dataSourceSchema>
export type ClubRole = z.infer<typeof clubRoleSchema>
export type RefereeRole = z.infer<typeof refereeRoleSchema>
export type TournamentStatus = z.infer<typeof tournamentStatusSchema>
export type Gender = z.infer<typeof genderSchema>
export type RegistrationStatus = z.infer<typeof registrationStatusSchema>
export type StageType = z.infer<typeof stageTypeSchema>
export type MatchStatus = z.infer<typeof matchStatusSchema>

export const japLevelSchema = z.enum(['JAP1', 'JAP2', 'JAP3'])
export type JapLevel = z.infer<typeof japLevelSchema>
export const ageGroupSchema = z.enum([
  'U10',
  'U12',
  'U14',
  'U16',
  'U18',
  'SENIOR',
  'PLUS_45',
  'PLUS_55',
])
export const matchFormatSchema = z.enum(['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'D1', 'D2', 'E', 'F'])
export type AgeGroup = z.infer<typeof ageGroupSchema>
export type MatchFormatCode = z.infer<typeof matchFormatSchema>
