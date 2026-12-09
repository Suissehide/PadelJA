import { z } from 'zod'
import { japLevelSchema } from './enums'

/** Profil du compte connecté (JAP, adjoint, admin de club). */
export const meSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string(),
  licence: z.string().nullable(),
  japLevel: japLevelSchema.nullable(),
})

export const updateMeSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    licence: z
      .string()
      .trim()
      .regex(/^\d{7,8}$/, 'La licence FFT compte 7 ou 8 chiffres')
      .nullable(),
    japLevel: japLevelSchema.nullable(),
  })
  .partial()

export type Me = z.infer<typeof meSchema>
export type UpdateMeInput = z.infer<typeof updateMeSchema>
