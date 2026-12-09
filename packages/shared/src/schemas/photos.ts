import { z } from 'zod'

/** Photos de matchs (PJA-100) : JPEG réduit par l'app (1600 px), envoyé en base64. */
export const photoInputSchema = z.object({
  /** JPEG en base64 (sans préfixe data:), 2 Mo au plus. */
  data: z.string().min(100).max(2_800_000),
  width: z.number().int().min(1).max(4000),
  height: z.number().int().min(1).max(4000),
  caption: z.string().trim().max(140).default(''),
  matchId: z.string().nullable().optional(),
  /** Pas de mineur reconnaissable, ou accord du club et des parents (PJA-52). */
  consent: z.literal(true, { error: 'Confirmez l’accord pour les mineurs' }),
})
export const photoSchema = z.object({
  id: z.string(),
  caption: z.string(),
  matchId: z.string().nullable(),
  width: z.number().int(),
  height: z.number().int(),
  /** Chemin de l'image sur l'API (/public/photos/<id>.jpg). */
  path: z.string(),
  /** Retrait demandé par un joueur : masquée jusqu'à la décision du JA. */
  hidden: z.boolean(),
  createdAt: z.string(),
})
export const photoListSchema = z.array(photoSchema)
export type Photo = z.infer<typeof photoSchema>
