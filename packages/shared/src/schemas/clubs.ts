import { z } from 'zod'
import { clubRoleSchema } from './enums'
import { clubSchema, courtSchema } from './models'

/** Version du contrat de sous-traitance RGPD (PJA-51) que l'admin accepte en créant un club. */
export const DPA_VERSION = '2026-12'

/** Conditions acceptées par le JA qui tient un tournoi sans le club : il est lui-même responsable des données (PJA-134). */
export const HOSTED_CLUB_TERMS_VERSION = '2026-12-ja'

const optionalText = (max: number) => z.string().trim().min(1).max(max).nullable().optional()

const clubFields = {
  name: z.string().trim().min(1).max(120),
  address: optionalText(200),
  city: optionalText(80),
  /** Adresse https, ou image envoyée depuis l'app (PNG réduit à 256 px, en data URL). */
  logoUrl: z
    .union([
      z.url({ protocol: /^https?$/ }),
      z
        .string()
        .max(400_000, 'Logo trop lourd')
        .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/, 'Image invalide'),
    ])
    .nullable()
    .optional(),
  color: clubSchema.shape.color.optional(),
  openingHours: optionalText(200),
}

/** Sous-domaines réservés à Padel JA. */
export const RESERVED_SUBDOMAINS = ['www', 'app', 'api', 'admin', 'mail', 'tv', 'status', 'docs']
/** Marque blanche Club Pro (PJA-99), réglée par l'admin du club. */
const brandFields = {
  subdomain: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/, 'De 3 à 30 lettres, chiffres ou tirets')
    .refine((v) => !RESERVED_SUBDOMAINS.includes(v), 'Sous-domaine réservé')
    .nullable(),
  customDomain: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/, 'Nom de domaine invalide (ex. tournois.monclub.fr)')
    .nullable(),
  hidePoweredBy: z.boolean(),
  /** Bilan mensuel envoyé le 1er du mois (PJA-107). */
  monthlyReport: z.boolean(),
}

/** Création d'un club : impossible sans accepter le contrat de sous-traitance. */
export const createClubSchema = z.object({
  ...clubFields,
  dpaAccepted: z.literal(true, { error: 'Le contrat de sous-traitance doit être accepté' }),
})
/** Club pas encore sur Padel JA (PJA-134) : le JA donne le nom, la ville et le nombre de pistes. */
export const createHostedClubSchema = z.object({
  name: clubFields.name,
  city: clubFields.city,
  address: clubFields.address,
  /** Pistes créées d'office : « Piste 1 », « Piste 2 »… */
  courts: z.number().int().min(1).max(30),
  termsAccepted: z.literal(true, {
    error: 'Les conditions du juge-arbitre doivent être acceptées',
  }),
})
export type CreateHostedClubInput = z.infer<typeof createHostedClubSchema>

export const updateClubSchema = z.object({ ...clubFields, ...brandFields }).partial()

/** Club vu par un membre : ses rôles servent au sélecteur de club et à masquer ce qu'il ne peut pas faire. */
export const myClubSchema = clubSchema.extend({ roles: z.array(clubRoleSchema) })

const courtFields = {
  name: courtSchema.shape.name,
  indoor: z.boolean().optional(),
  lighting: z.boolean().optional(),
  isCentral: z.boolean().optional(),
  active: z.boolean().optional(),
  position: courtSchema.shape.position.optional(),
  mapX: courtSchema.shape.mapX.optional(),
  mapY: courtSchema.shape.mapY.optional(),
  mapVertical: z.boolean().optional(),
  closedUntil: courtSchema.shape.closedUntil.optional(),
  closedReason: courtSchema.shape.closedReason.optional(),
}
export const createCourtSchema = z.object(courtFields)
export const updateCourtSchema = z.object(courtFields).partial()

/** Fermeture envisagée jusqu'à cette date incluse (absente = jusqu'à nouvel ordre). */
export const courtImpactQuerySchema = z.object({ until: z.iso.date().optional() })

/** Avant de fermer une piste : tournois à venir qui ont des matchs prévus dessus. */
export const courtImpactSchema = z.object({
  tournaments: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      startsOn: z.iso.date(),
      /** Matchs pas encore joués, placés sur la piste. */
      matches: z.number().int(),
    }),
  ),
})
export type CourtImpact = z.infer<typeof courtImpactSchema>

/** État de chaque outil du club, pour les cartes de la page Club. */
export const clubToolsSchema = z.object({
  leagues: z.object({ running: z.number().int(), total: z.number().int() }),
  circuits: z.number().int(),
  animations: z.object({ total: z.number().int(), lastOn: z.iso.date().nullable() }),
  players: z.number().int(),
  /** Club Pro et nombre de canaux TV configurés. */
  tv: z.object({ pro: z.boolean(), channels: z.number().int() }),
  /** Sites du réseau (1 = club seul). */
  sites: z.number().int(),
})
export type ClubTools = z.infer<typeof clubToolsSchema>

export const memberSchema = z.object({
  userId: z.string(),
  name: z.string(),
  email: z.string(),
  role: clubRoleSchema,
})

/** Rôles voulus pour un membre (PUT) ; pour le retirer du club, DELETE. */
export const memberRolesSchema = z.object({ roles: z.array(clubRoleSchema).min(1).max(3) })
export type MemberRolesInput = z.infer<typeof memberRolesSchema>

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
const invitationToken = z.string().min(20).max(100)
export const acceptInvitationSchema = z.object({
  token: invitationToken,
  /**
   * Reprise d'un club provisoire (PJA-134) : le contrat est accepté au nom du club ; avec `clubId`,
   * les tournois rejoignent ce club existant au lieu d'en créer un.
   */
  handover: z
    .object({
      dpaAccepted: z.literal(true, { error: 'Le contrat de sous-traitance doit être accepté' }),
      clubId: z.string().nullable().optional(),
    })
    .optional(),
})
export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>

export const previewInvitationSchema = z.object({ token: invitationToken })
/** Ce que l'invitation propose, avant de l'accepter. */
export const invitationPreviewSchema = z.object({
  clubName: z.string(),
  city: z.string().nullable(),
  /** Reprise d'un club tenu jusque-là par un JA. */
  handover: z.boolean(),
  tournaments: z.number().int(),
  /** Clubs dont l'invité est administrateur : il peut y ranger les tournois repris. */
  clubs: z.array(z.object({ id: z.string(), name: z.string(), city: z.string().nullable() })),
})
export type InvitationPreview = z.infer<typeof invitationPreviewSchema>

/** Proposer au vrai club de reprendre son club provisoire. */
export const handoverSchema = z.object({ email: z.email().transform((e) => e.toLowerCase()) })

export type CreateClubInput = z.infer<typeof createClubSchema>
export type UpdateClubInput = z.infer<typeof updateClubSchema>
export type MyClub = z.infer<typeof myClubSchema>
export type CreateCourtInput = z.infer<typeof createCourtSchema>
export type UpdateCourtInput = z.infer<typeof updateCourtSchema>
export type Member = z.infer<typeof memberSchema>
export type CreateInvitationInput = z.infer<typeof createInvitationSchema>
export type Invitation = z.infer<typeof invitationSchema>

// ---------- Mode TV Club Pro (PJA-71) ----------

export const TV_VIEWS = ['COURTS', 'MAP', 'NEXT', 'RESULTS', 'CENTRAL', 'SPONSORS'] as const
export const TV_VIEW_LABELS: Record<(typeof TV_VIEWS)[number], string> = {
  COURTS: 'Pistes',
  MAP: 'Plan du club',
  NEXT: 'À suivre',
  RESULTS: 'Classements',
  CENTRAL: 'Piste centrale',
  SPONSORS: 'Sponsors',
}
export const tvConfigSchema = z.object({
  channels: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9-]{1,20}$/, 'Identifiant : minuscules, chiffres, tirets'),
        name: z.string().trim().min(1).max(40),
        views: z.array(z.enum(TV_VIEWS)).min(1),
        rotateSec: z.number().int().min(5).max(120),
      }),
    )
    .max(8, '8 canaux au plus'),
  sponsors: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(60),
        logoUrl: z.url({ protocol: /^https$/ }),
        /** Site du sponsor : clics comptés (PJA-106). */
        url: z.url({ protocol: /^https$/ }).optional(),
        seconds: z.number().int().min(3).max(60),
      }),
    )
    .max(20),
})
export const clubTvSchema = z.object({ pro: z.boolean(), config: tvConfigSchema })
export type TvConfig = z.infer<typeof tvConfigSchema>

// ---------- Espace club : statistiques et page publique (PJA-72) ----------

const fill = z.object({ label: z.string(), teams: z.number().int(), capacity: z.number().int() })
export const clubStatsSchema = z.object({
  totals: z.object({
    tournaments: z.number().int(),
    teams: z.number().int(),
    /** Remplissage moyen des tournois passés et en cours (0 à 1). */
    fill: z.number(),
    onlineCents: z.number().int(),
    onSiteCents: z.number().int(),
  }),
  tournaments: z.array(
    z.object({
      id: z.string(),
      code: z.string(),
      name: z.string(),
      startsOn: z.string(),
      status: z.string(),
      upcoming: z.boolean(),
      teams: z.number().int(),
      capacity: z.number().int(),
      /** Jours entre la première inscription et celle qui a rempli le tournoi ; null s'il n'est pas complet. */
      daysToFill: z.number().nullable(),
      onlineCents: z.number().int(),
      onSiteCents: z.number().int(),
      events: z.array(fill),
    }),
  ),
  categories: z.array(fill.extend({ tournaments: z.number().int() })),
  /** Joueurs fidèles : au moins 2 tournois du club. */
  players: z.array(
    z.object({
      name: z.string(),
      licence: z.string(),
      tournaments: z.number().int(),
      categories: z.array(z.string()),
    }),
  ),
})
export const publicClubSchema = z.object({
  name: z.string(),
  /** Club Pro : widget pour le site du club (PJA-73). */
  pro: z.boolean(),
  city: z.string().nullable(),
  address: z.string().nullable(),
  logoUrl: z.string().nullable(),
  color: z.string().nullable(),
  tournaments: z.array(
    z.object({
      code: z.string(),
      name: z.string(),
      startsOn: z.string(),
      endsOn: z.string(),
      status: z.string(),
      upcoming: z.boolean(),
      registrationOpen: z.boolean(),
      /** Date prévue avant le dernier report. */
      postponedFrom: z.string().nullable(),
      events: z.array(z.string()),
    }),
  ),
})
export type ClubStats = z.infer<typeof clubStatsSchema>
export type PublicClub = z.infer<typeof publicClubSchema>

export const apiKeySchema = z.object({ key: z.string() })

// ---------- Réseau de clubs (PJA-77) ----------

export const createOrganizationSchema = z.object({ name: z.string().trim().min(1).max(80) })
export const addSiteSchema = z.union([
  /** Rattacher un club existant (il faut en être admin). */
  z.object({ clubId: z.string().min(1) }),
  /** Créer un nouveau site. */
  z.object({ name: z.string().trim().min(1).max(80), city: z.string().trim().max(80).nullable() }),
])
const siteTotals = z.object({
  id: z.string(),
  name: z.string(),
  city: z.string().nullable(),
  main: z.boolean(),
  tournaments: z.number().int(),
  teams: z.number().int(),
  onlineCents: z.number().int(),
  onSiteCents: z.number().int(),
})
export const organizationSchema = z.object({
  id: z.string(),
  name: z.string(),
  mainClubId: z.string(),
  sites: z.array(siteTotals),
  totals: siteTotals.omit({ id: true, name: true, city: true, main: true }),
})
export type Organization = z.infer<typeof organizationSchema>
export const networkSchema = z
  .object({ name: z.string(), mainClubId: z.string(), admin: z.boolean() })
  .nullable()

/** Marque d'un club pour ses pages publiques (Club Pro uniquement, sinon null). */
export const publicBrandSchema = z.object({
  clubId: z.string(),
  clubName: z.string(),
  color: z.string().nullable(),
  logoUrl: z.string().nullable(),
  poweredBy: z.boolean(),
})
export type PublicBrand = z.infer<typeof publicBrandSchema>

// ---------- Audience des sponsors (PJA-106) ----------

/** Signal envoyé par la page en direct (visite) ou l'écran TV (sponsor affiché N secondes). */
export const audienceBeaconSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('page') }),
  z.object({
    kind: z.literal('tv'),
    sponsor: z.string().max(60),
    seconds: z.number().int().min(1).max(60),
  }),
])
export const sponsorStatsSchema = z.object({
  from: z.string(),
  to: z.string(),
  sponsors: z.array(
    z.object({
      name: z.string(),
      views: z.number().int(),
      tvSeconds: z.number().int(),
      clicks: z.number().int(),
    }),
  ),
  tournaments: z.array(
    z.object({ name: z.string(), code: z.string(), visitors: z.number().int() }),
  ),
})
export type SponsorStats = z.infer<typeof sponsorStatsSchema>

// ---------- Bilan mensuel du club (PJA-107) ----------

const monthFigures = z.object({
  tournaments: z.number().int(),
  teams: z.number().int(),
  /** Remplissage moyen des épreuves (0 à 1). */
  fill: z.number(),
  onlineCents: z.number().int(),
  onSiteCents: z.number().int(),
  visitors: z.number().int(),
})
export const monthlyReportSchema = z.object({
  /** Mois « AAAA-MM ». */
  month: z.string(),
  club: z.string(),
  current: monthFigures,
  previous: monthFigures,
  categories: z.array(
    z.object({ label: z.string(), teams: z.number().int(), capacity: z.number().int() }),
  ),
  sponsors: z.array(
    z.object({
      name: z.string(),
      views: z.number().int(),
      tvSeconds: z.number().int(),
      clicks: z.number().int(),
    }),
  ),
  /** Rien dans le mois : pas d'envoi. */
  empty: z.boolean(),
})
export type MonthlyReport = z.infer<typeof monthlyReportSchema>

// ---------- Import générique : correspondances et base joueurs du club (PJA-112) ----------

export const clubImportTemplateSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{3,60}$/),
  layout: z.enum(['pair-per-row', 'player-per-row']),
  columns: z.record(z.string(), z.array(z.string().min(1).max(120)).min(1)),
  required: z.array(z.string()).optional(),
})
export const clubImportTemplatesSchema = z.array(clubImportTemplateSchema).max(20)
export const clubPlayerSchema = z.object({
  licence: z.string(),
  lastName: z.string(),
  firstName: z.string(),
  sex: z.enum(['M', 'F']),
  birthYear: z.number().int().nullable(),
  ranking: z.number().int().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
})
export type ClubPlayer = z.infer<typeof clubPlayerSchema>
