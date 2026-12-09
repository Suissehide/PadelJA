import { z } from 'zod'
import { clubRoleSchema } from './enums'
import { clubSchema, courtSchema } from './models'

/** Version du contrat de sous-traitance RGPD (PJA-51) que l'admin accepte en créant un club. */
export const DPA_VERSION = '2026-12'

const optionalText = (max: number) => z.string().trim().min(1).max(max).nullable().optional()

const clubFields = {
  name: z.string().trim().min(1).max(120),
  address: optionalText(200),
  city: optionalText(80),
  logoUrl: z.url().nullable().optional(),
  color: clubSchema.shape.color.optional(),
  openingHours: optionalText(200),
}

/** Création d'un club : impossible sans accepter le contrat de sous-traitance. */
export const createClubSchema = z.object({
  ...clubFields,
  dpaAccepted: z.literal(true, { error: 'Le contrat de sous-traitance doit être accepté' }),
})
export const updateClubSchema = z.object(clubFields).partial()

/** Club vu par un membre : ses rôles servent au sélecteur de club et à masquer ce qu'il ne peut pas faire. */
export const myClubSchema = clubSchema.extend({ roles: z.array(clubRoleSchema) })

const courtFields = {
  name: courtSchema.shape.name,
  indoor: z.boolean().optional(),
  lighting: z.boolean().optional(),
  isCentral: z.boolean().optional(),
  active: z.boolean().optional(),
  position: courtSchema.shape.position.optional(),
}
export const createCourtSchema = z.object(courtFields)
export const updateCourtSchema = z.object(courtFields).partial()

export const memberSchema = z.object({
  userId: z.string(),
  name: z.string(),
  email: z.string(),
  role: clubRoleSchema,
})

export const createInvitationSchema = z.object({
  email: z.email().transform((e) => e.toLowerCase()),
  role: clubRoleSchema,
})
export const invitationSchema = z.object({
  id: z.string(),
  email: z.string(),
  role: clubRoleSchema,
  expiresAt: z.iso.datetime(),
  acceptedAt: z.iso.datetime().nullable(),
  revokedAt: z.iso.datetime().nullable(),
})
export const acceptInvitationSchema = z.object({ token: z.string().min(20).max(100) })

export type CreateClubInput = z.infer<typeof createClubSchema>
export type UpdateClubInput = z.infer<typeof updateClubSchema>
export type MyClub = z.infer<typeof myClubSchema>
export type CreateCourtInput = z.infer<typeof createCourtSchema>
export type UpdateCourtInput = z.infer<typeof updateCourtSchema>
export type Member = z.infer<typeof memberSchema>
export type CreateInvitationInput = z.infer<typeof createInvitationSchema>
export type Invitation = z.infer<typeof invitationSchema>
