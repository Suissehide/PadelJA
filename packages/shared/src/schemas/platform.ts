import { z } from 'zod'

// ---------- Back-office plateforme (PJA-78) ----------

export const platformSearchSchema = z.object({
  clubs: z.array(
    z.object({ id: z.string(), name: z.string(), city: z.string().nullable(), pro: z.boolean() }),
  ),
  users: z.array(z.object({ id: z.string(), email: z.string(), name: z.string() })),
})
export const platformClubSchema = z.object({
  id: z.string(),
  name: z.string(),
  city: z.string().nullable(),
  pro: z.boolean(),
  organization: z.string().nullable(),
  createdAt: z.string(),
  tournaments: z.number().int(),
  members: z.array(
    z.object({ userId: z.string(), email: z.string(), name: z.string(), role: z.string() }),
  ),
  /** Encaissé en ligne et commissions Padel JA (frais de service), en centimes. */
  onlineCents: z.number().int(),
  commissionCents: z.number().int(),
})
export const platformClubUpdateSchema = z.object({ pro: z.boolean() })
export const mojaTemplateSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{3,60}$/),
  layout: z.enum(['pair-per-row', 'player-per-row']),
  columns: z.record(z.string(), z.array(z.string().min(1)).min(1)),
  active: z.boolean(),
})
/** Référentiel FFT d'une saison : on contrôle les clés indispensables, le reste suit le type FftRules. */
export const rulesVersionSchema = z.object({
  version: z.string().regex(/^\d{4}-\d{4}$/),
  /** Jour d'activation (AAAA-MM-JJ), à 00:00 heure de Paris ; null = préparée sans date. */
  activatesOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  rules: z
    .object({
      sportingYear: z.number().int(),
      categories: z.array(z.string()).min(1),
      formats: z.record(z.string(), z.unknown()),
      points: z.record(z.string(), z.unknown()),
    })
    .passthrough(),
})
export const rulesStatusSchema = z.object({
  active: z.string(),
  versions: z.array(rulesVersionSchema),
})
export const auditEntrySchema = z.object({
  id: z.string(),
  actorId: z.string(),
  action: z.string(),
  target: z.string(),
  before: z.unknown().nullable(),
  after: z.unknown().nullable(),
  createdAt: z.string(),
})
export const impersonationSchema = z.object({ userId: z.string(), email: z.string() })

export type PlatformClub = z.infer<typeof platformClubSchema>
export type MojaTemplateInput = z.infer<typeof mojaTemplateSchema>
