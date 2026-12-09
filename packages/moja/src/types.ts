import { z } from 'zod'

/** Titulaire (tableau final), qualifications, liste d'attente, wild-card. */
export const registrationStatusSchema = z.enum(['MAIN', 'QUALIFYING', 'WAITLIST', 'WILDCARD'])
export type RegistrationStatus = z.infer<typeof registrationStatusSchema>

/** Données gardées d'un joueur : rien de plus que ce dont le tournoi a besoin (minimisation RGPD). */
export const mojaPlayerSchema = z.object({
  licence: z.string().regex(/^\d{7,}$/),
  lastName: z.string(),
  firstName: z.string(),
  sex: z.enum(['M', 'F']).nullable(),
  birthYear: z.number().int().nullable(),
  ranking: z.number().int().positive().nullable(),
})

export const mojaPairSchema = z.object({
  /** Clé stable (licences triées) : retrouve la paire au réimport. */
  key: z.string(),
  status: registrationStatusSchema,
  players: z.tuple([mojaPlayerSchema, mojaPlayerSchema]),
  /** Poids = somme des classements (null si un joueur n'est pas classé). */
  weight: z.number().int().nullable(),
  /** Ligne du fichier (1 = première ligne), pour les messages. */
  row: z.number().int(),
})

export const mojaWarningSchema = z.object({
  row: z.number().int().nullable(),
  code: z.enum([
    'MISSING_LICENCE',
    'DUPLICATE_PLAYER',
    'DUPLICATE_PAIR',
    'INCOMPLETE_PAIR',
    'AGE_MISMATCH',
    'MIXED_MISMATCH',
    'REFEREE_PLAYING',
  ]),
  message: z.string(),
})

/** Ce que l'en-tête du fichier dit du tournoi, pour le créer ou le lier (PJA-19). */
export const mojaMetadataSchema = z.object({
  name: z.string().nullable(),
  club: z.string().nullable(),
  mojaId: z.string().nullable(),
  category: z.string().nullable(),
  gender: z.enum(['MEN', 'WOMEN', 'MIXED']).nullable(),
  startsOn: z.string().nullable(),
  endsOn: z.string().nullable(),
})

export const mojaImportSchema = z.object({
  template: z.string(),
  metadata: mojaMetadataSchema,
  layout: z.enum(['pair-per-row', 'player-per-row']),
  pairs: z.array(mojaPairSchema),
  warnings: z.array(mojaWarningSchema),
})

export type MojaPlayer = z.infer<typeof mojaPlayerSchema>
export type MojaPair = z.infer<typeof mojaPairSchema>
export type MojaWarning = z.infer<typeof mojaWarningSchema>
export type MojaMetadata = z.infer<typeof mojaMetadataSchema>
export type MojaImport = z.infer<typeof mojaImportSchema>
