import { z } from 'zod'
import { playerSexSchema, registrationStatusSchema } from './enums'
import { licenceSchema } from './registrations'

const importPlayerSchema = z.object({
  licence: licenceSchema,
  lastName: z.string().min(1).max(60),
  firstName: z.string().max(60),
  sex: playerSexSchema.nullable(),
  birthYear: z.number().int().nullable(),
  ranking: z.number().int().positive().nullable(),
})

/** Paire lue localement dans l'export MOJA (@padelja/moja), envoyée telle quelle à l'API. */
export const importPairSchema = z.object({
  key: z.string(),
  status: z.enum(['MAIN', 'QUALIFYING', 'WAITLIST', 'WILDCARD']),
  players: z.tuple([importPlayerSchema, importPlayerSchema]),
})

export const importRequestSchema = z.object({
  fileName: z.string().max(200),
  template: z.string().max(80),
  pairs: z.array(importPairSchema).max(500),
  /** Validation ligne par ligne : clés des paires retenues. Absent = tout le diff. */
  accept: z.array(z.string()).optional(),
})

const diffLine = z.object({
  key: z.string(),
  label: z.string(),
  status: registrationStatusSchema,
})

export const importDiffSchema = z.object({
  added: z.array(diffLine),
  removed: z.array(diffLine),
  changed: z.array(diffLine.extend({ changes: z.array(z.string()) })),
  /** Saisies à la main (WC, statut, partenaire) que le fichier contredit : jamais écrasées. */
  conflicts: z.array(diffLine.extend({ reason: z.string() })),
  unchanged: z.number().int(),
})

export const importJobSchema = z.object({
  id: z.string(),
  fileName: z.string(),
  template: z.string().nullable(),
  status: z.string(),
  createdAt: z.string(),
  diff: importDiffSchema.nullable(),
})

export const importResultSchema = z.object({ job: importJobSchema, diff: importDiffSchema })

export type ImportPair = z.infer<typeof importPairSchema>
export type ImportRequest = z.infer<typeof importRequestSchema>
export type ImportDiff = z.infer<typeof importDiffSchema>
export type ImportJob = z.infer<typeof importJobSchema>
