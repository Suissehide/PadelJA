import { z } from 'zod'
import { publicBrandSchema } from './clubs'
import {
  dataSourceSchema,
  genderSchema,
  playerSexSchema,
  type RegistrationStatus,
  registrationStatusSchema,
} from './enums'

/** Licence FFT : chiffres seulement, zéros de tête rétablis (Excel les perd). */
export const licenceSchema = z
  .string()
  .transform((v) => v.replace(/\D/g, ''))
  .pipe(z.string().regex(/^\d{5,8}$/, 'Licence FFT : 7 ou 8 chiffres'))
  .transform((v) => v.padStart(7, '0'))

export const playerInputSchema = z.object({
  licence: licenceSchema,
  firstName: z.string().trim().min(1).max(60),
  lastName: z.string().trim().min(1).max(60),
  sex: playerSexSchema,
  birthYear: z.number().int().min(1900).max(2100).nullable().default(null),
  ranking: z.number().int().positive().nullable().default(null),
  /** Contacts pour les convocations, facultatifs. */
  email: z.email().nullable().default(null),
  phone: z.string().trim().max(20).nullable().default(null),
})

/** Opposition d'un joueur à l'affichage public de son nom (« Joueur masqué »), à tout moment. */
export const hideNameSchema = z.object({ hideName: z.boolean() })

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const slotSchema = z.object({ from: hhmm, to: hhmm })
/**
 * Disponibilités structurées (PJA-118) : semaine type (lundi = 0, 3 créneaux par jour au plus) et
 * exceptions datées (aucun créneau = journée indisponible). null : non renseignées.
 */
export const availabilitySlotsSchema = z
  .object({
    week: z.array(z.array(slotSchema).max(3)).length(7),
    exceptions: z
      .array(
        z.object({
          date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          slots: z.array(slotSchema).max(3),
        }),
      )
      .max(60),
  })
  .nullable()
export type AvailabilitySlots = z.infer<typeof availabilitySlotsSchema>
export const registrationAvailabilitySchema = z.object({
  availabilitySlots: availabilitySlotsSchema,
})

/** Étiquettes de couleur du JA sur une paire (PJA-117), jamais publiées. */
export const REGISTRATION_TAGS = ['rouge', 'orange', 'jaune', 'vert', 'bleu', 'violet'] as const
export const registrationTagsSchema = z.object({
  tags: z
    .array(z.object({ color: z.enum(REGISTRATION_TAGS), label: z.string().trim().max(30) }))
    .max(6),
})

/** Statuts qu'un JAP donne à la main ; « désisté » passe par le désistement. */
export const manualStatusSchema = z.enum(['CONFIRMED', 'QUALIFYING', 'WILDCARD', 'WAITLIST'])

export const createRegistrationSchema = z.object({
  players: z.tuple([playerInputSchema, playerInputSchema]),
  status: manualStatusSchema.default('CONFIRMED'),
})
export const changeRegistrationStatusSchema = z.object({ status: manualStatusSchema })
export const withdrawSchema = z.object({
  /** Avant tableaux : promouvoir la première paire en attente. */
  promote: z.boolean().default(true),
})

export const registrationPlayerSchema = z.object({
  id: z.string(),
  licence: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  sex: playerSexSchema,
  birthYear: z.number().int().nullable(),
  ranking: z.number().int().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  hideName: z.boolean(),
})

// ---------- Tarifs par joueur et parts (13/12/2026) ----------

export const RATE_KINDS = ['MEMBER', 'YOUTH', 'OTHER'] as const
export const RATE_KIND_LABELS: Record<(typeof RATE_KINDS)[number], string> = {
  MEMBER: 'Membres du club (d’office)',
  YOUTH: 'Moins de 18 ans (d’office)',
  OTHER: 'Au choix du juge-arbitre',
}
export const eventRateSchema = z.object({
  id: z.string().optional(),
  label: z.string().trim().min(1).max(40),
  kind: z.enum(RATE_KINDS),
  priceCents: z.number().int().min(0).max(100_000),
})
export const eventRatesSchema = z.object({ rates: z.array(eventRateSchema).max(10) })
export const eventRatesResultSchema = z.array(eventRateSchema.required({ id: true }))
export type EventRate = z.infer<typeof eventRateSchema>

/** Part d'un joueur dans une inscription. */
export const registrationShareSchema = z.object({
  id: z.string(),
  playerId: z.string(),
  /** Tarif réduit appliqué, null = plein tarif. */
  rateId: z.string().nullable(),
  rateLabel: z.string().nullable(),
  /** Tarif choisi par le JAP (sinon appliqué d'office). */
  rateManual: z.boolean(),
  priceCents: z.number().int(),
  paidCents: z.number().int(),
})
/** Tarif d'un joueur choisi par le JAP : un tarif de l'épreuve, BASE (plein tarif), ou null (d'office). */
export const shareRateSchema = z.object({ rateId: z.string().nullable() })
/** Deux joueurs inscrits seuls dont le JA forme une paire. */
export const pairSolosSchema = z.object({ registrationIds: z.tuple([z.string(), z.string()]) })

export const registrationDetailSchema = z.object({
  id: z.string(),
  status: registrationStatusSchema,
  weight: z.number().int().nullable(),
  wildcardNumber: z.number().int().nullable(),
  waitlistRank: z.number().int().nullable(),
  /** Rang d'entrée 1 à N par poids (tableau final) ; les premiers sont têtes de série. */
  seed: z.number().int().nullable(),
  source: dataSourceSchema,
  teamId: z.string(),
  /** Forfait déclaré le jour J (W.O. sur la suite de l'épreuve). */
  forfeited: z.boolean(),
  tags: registrationTagsSchema.shape.tags,
  /** Paiements en ligne de la paire (PJA-56/57). */
  payments: z.array(
    z.object({
      id: z.string(),
      amountCents: z.number().int(),
      refundedCents: z.number().int(),
      status: z.string(),
    }),
  ),
  players: z.array(registrationPlayerSchema),
  /** Part de chaque joueur : tarif appliqué et ce qu'il a déjà réglé. */
  shares: z.array(registrationShareSchema),
  /** Inscription en ligne : contact du capitaine et disponibilités (PJA-53). */
  contactEmail: z.string().nullable(),
  contactPhone: z.string().nullable(),
  availability: z.string().nullable(),
  availabilitySlots: availabilitySlotsSchema,
  /** Motifs de l'état « à valider » (PJA-54). */
  validationReasons: z.array(z.string()),
  /** Place offerte depuis la liste d'attente, à confirmer avant (PJA-55). */
  offerExpiresAt: z.string().nullable(),
})

export const eventRegistrationsSchema = z.object({
  eventId: z.string(),
  maxTeams: z.number().int(),
  blockedSpots: z.number().int(),
  /** Places du tableau final encore libres (titulaires et WC comptés, places bloquées déduites). */
  freeSpots: z.number().int(),
  drawSeed: z.string().nullable(),
  seededAt: z.string().nullable(),
  registrations: z.array(registrationDetailSchema),
})

/** Rangs des non-classés, indiqués par MOJA (ex. 13 026 si 25 joueurs sont ex aequo au 13 000e rang). */
export const seedingSchema = z.object({
  ncRankMen: z.number().int().positive(),
  ncRankWomen: z.number().int().positive(),
  /** Graine imposée pour rejouer un calcul ; sinon tirée au hasard et enregistrée. */
  seed: z.string().min(4).max(64).optional(),
})
export const swapSeedsSchema = z.object({
  a: z.string(),
  b: z.string(),
  reason: z.string().trim().min(3).max(200),
})

/** Décision du JAP sur une inscription « à valider » ; le message part au capitaine. */
export const validationDecisionSchema = z.object({
  accept: z.boolean(),
  message: z.string().trim().max(500).default(''),
})

export const REGISTRATION_STATUS_LABEL: Record<RegistrationStatus, string> = {
  CONFIRMED: 'Titulaire',
  QUALIFYING: 'Qualifications',
  WILDCARD: 'Wild card',
  WAITLIST: 'Liste d’attente',
  WITHDRAWN: 'Désistée',
  PENDING_VALIDATION: 'À valider',
  SOLO: 'Seul, sans partenaire',
}

/**
 * Poids de la paire : somme des classements, plus petit = plus fort. null si un joueur n'est pas classé.
 * ponytail: les non-classés ont une valeur FFT par défaut, le calcul exact arrive avec PJA-21.
 */
export const pairWeight = (rankings: (number | null)[]) =>
  rankings.every((r) => r !== null) ? rankings.reduce<number>((a, r) => a + (r ?? 0), 0) : null

/** Numéros de WC par poids : WC1 = la plus forte ; les non-classées en dernier. */
export function wildcardNumbers<T extends { id: string; weight: number | null }>(wildcards: T[]) {
  const sorted = [...wildcards].sort(
    (a, b) => (a.weight ?? Number.POSITIVE_INFINITY) - (b.weight ?? Number.POSITIVE_INFINITY),
  )
  return new Map(sorted.map((w, i) => [w.id, i + 1]))
}

export type PlayerInput = z.infer<typeof playerInputSchema>
export type CreateRegistrationInput = z.infer<typeof createRegistrationSchema>
export type ManualStatus = z.infer<typeof manualStatusSchema>
export type RegistrationDetail = z.infer<typeof registrationDetailSchema>
export type SeedingInput = z.infer<typeof seedingSchema>
export type EventRegistrations = z.infer<typeof eventRegistrationsSchema>

// ---------- Inscription en ligne (PJA-53) ----------

/** Joueur saisi par la paire elle-même : licence, nom, sexe, année de naissance (mineurs, PJA-52). */
export const onlinePlayerSchema = playerInputSchema.pick({
  licence: true,
  firstName: true,
  lastName: true,
  sex: true,
  birthYear: true,
  ranking: true,
})

/** Joueur déjà connu du club, retrouvé par sa licence pour remplir le formulaire plus vite. */
export const knownPlayerSchema = onlinePlayerSchema.omit({ licence: true })
export type KnownPlayer = z.infer<typeof knownPlayerSchema>

/** Délai minimum entre l'ouverture du formulaire et l'envoi : en dessous, c'est un robot. */
export const MIN_FILL_MS = 3000

export const onlineRegistrationSchema = z.object({
  /** Un seul joueur : inscription seule, le juge-arbitre forme la paire. */
  players: z.union([
    z.tuple([onlinePlayerSchema, onlinePlayerSchema]),
    z.tuple([onlinePlayerSchema]),
  ]),
  /** E-mail du partenaire : il reçoit le lien pour payer sa part (facultatif). */
  partnerEmail: z.email().optional(),
  /** Contact du capitaine : confirmation et lien de gestion. */
  email: z.email(),
  phone: z.string().trim().min(6).max(20),
  availability: z.string().trim().max(300).default(''),
  availabilitySlots: availabilitySlotsSchema.default(null),
  /** Information RGPD lue et acceptée. */
  consent: z.literal(true),
  /** Anti-robot : champ caché, laissé vide par un humain. */
  website: z.string().default(''),
  /** Anti-robot : millisecondes depuis l'ouverture du formulaire. */
  elapsedMs: z.number().int().min(0),
  /**
   * Lien de gestion d'une inscription déjà envoyée : le formulaire la modifie (retour à
   * l'étape Paire) au lieu d'en créer une deuxième.
   */
  replaceToken: z.string().min(20).max(64).optional(),
})
export type OnlineRegistrationInput = z.infer<typeof onlineRegistrationSchema>

export const onlineRegistrationResultSchema = z.object({
  status: registrationStatusSchema,
  waitlistRank: z.number().int().nullable(),
  /** Lien de gestion (modifier, se désister), aussi envoyé par e-mail. */
  manageUrl: z.string(),
  /** Épreuve payante : la place est tenue jusqu'au paiement (PJA-56). */
  paymentDue: z.boolean(),
})

export const registrationEventSchema = z.object({
  id: z.string(),
  label: z.string(),
  gender: genderSchema,
  /** Prix par joueur (plein tarif). */
  priceCents: z.number().int(),
  rates: z.array(z.object({ label: z.string(), priceCents: z.number().int() })).default([]),
  maxTeams: z.number().int(),
  freeSpots: z.number().int(),
  waitlist: z.number().int(),
  solos: z.number().int().default(0),
  closesAt: z.string().nullable(),
  /** Date du cut : sélection des paires au poids (PJA-103). */
  cutAt: z.string().nullable().optional(),
  open: z.boolean(),
  cancelled: z.boolean().default(false),
})
export const registrationPageSchema = z.object({
  tournament: z.object({
    code: z.string(),
    name: z.string(),
    clubName: z.string(),
    startsOn: z.string(),
    endsOn: z.string(),
    /** Règle de remboursement du club, si une épreuve se paie en ligne. */
    refundPolicy: z.string().nullable(),
  }),
  events: z.array(registrationEventSchema),
  /** Marque blanche Club Pro (PJA-99). */
  brand: publicBrandSchema.nullable().optional(),
})
export type RegistrationPage = z.infer<typeof registrationPageSchema>

/** Recherche de tournois côté joueur (PJA-97). */
export const tournamentSearchQuerySchema = z.object({
  city: z.string().trim().max(80).optional(),
  category: z.string().max(10).optional(),
  gender: genderSchema.optional(),
  from: z.iso.date().optional(),
})
export const tournamentSearchResultSchema = z.array(
  registrationPageSchema.extend({
    tournament: registrationPageSchema.shape.tournament.extend({ city: z.string().nullable() }),
  }),
)
export type TournamentSearchResult = z.infer<typeof tournamentSearchResultSchema>

/** Part d'un joueur vue depuis un lien public (gestion ou paiement). */
export const publicShareSchema = z.object({
  id: z.string(),
  player: z.string(),
  rateLabel: z.string().nullable(),
  priceCents: z.number().int(),
  remainingCents: z.number().int(),
  /** Lien de paiement de cette part (à envoyer au partenaire). */
  payUrl: z.string(),
})
export type PublicShare = z.infer<typeof publicShareSchema>

/** Report vu par un joueur : ancienne et nouvelle date, réponse déjà donnée. */
export const postponedSchema = z.object({
  from: z.iso.date(),
  startsOn: z.iso.date(),
  endsOn: z.iso.date(),
  reason: z.string().nullable(),
  confirmed: z.boolean(),
})
export type Postponed = z.infer<typeof postponedSchema>

/** Page de paiement d'une part, ouverte depuis le lien reçu par le joueur. */
export const sharePageSchema = z.object({
  tournament: z.string(),
  code: z.string(),
  eventLabel: z.string(),
  status: registrationStatusSchema,
  /** Le joueur de ce lien. */
  shareId: z.string(),
  shares: z.array(publicShareSchema.omit({ payUrl: true })),
  feeCents: z.number().int(),
  /** Paiement en ligne ouvert : place tenue jusqu'à cette date. */
  payBefore: z.string().nullable(),
  payable: z.boolean(),
  /** Tournoi ou épreuve annulé par l'organisateur. */
  cancelled: z.boolean(),
  /** Tournoi reporté : ce joueur confirme la nouvelle date ou se désiste. */
  postponed: postponedSchema.nullable(),
  canChange: z.boolean(),
})
export type SharePage = z.infer<typeof sharePageSchema>
/** Paiement en ligne : la part de ce lien, ou celles des deux joueurs. */
export const shareCheckoutSchema = z.object({ both: z.boolean().default(false) })

/** Inscription vue par la paire depuis son lien de gestion. */
export const managedRegistrationSchema = z.object({
  tournament: z.string(),
  code: z.string(),
  eventLabel: z.string(),
  status: registrationStatusSchema,
  waitlistRank: z.number().int().nullable(),
  players: z.array(z.object({ firstName: z.string(), lastName: z.string(), licence: z.string() })),
  /** Part de chaque joueur (paiement par joueur) : lien de paiement à transmettre au partenaire. */
  shares: z.array(publicShareSchema),
  /** Frais de service Padel JA par joueur, ajoutés au paiement en ligne (0 si le club les prend). */
  feeCents: z.number().int(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  availability: z.string().nullable(),
  availabilitySlots: availabilitySlotsSchema,
  offerExpiresAt: z.string().nullable(),
  /** Montant à régler pour garder la place (frais compris), null si rien à payer. */
  amountDueCents: z.number().int().nullable(),
  paid: z.boolean(),
  /** Tournoi ou épreuve annulé par l'organisateur. */
  cancelled: z.boolean(),
  /** Tournoi reporté : la paire confirme la nouvelle date ou se désiste. */
  postponed: postponedSchema.nullable(),
  /** Modifier ou se désister reste possible tant que les tableaux ne sont pas publiés. */
  canChange: z.boolean(),
})
export type ManagedRegistration = z.infer<typeof managedRegistrationSchema>

export const updateManagedRegistrationSchema = z.object({
  email: z.email(),
  phone: z.string().trim().min(6).max(20),
  availability: z.string().trim().max(300).default(''),
  availabilitySlots: availabilitySlotsSchema.default(null),
})

/** Cut d'une épreuve (PJA-103) : date, exécution, paires retenues et en attente (dans l'ordre). */
export const cutPreviewSchema = z.object({
  cutAt: z.string().nullable(),
  cutDoneAt: z.string().nullable(),
  retained: z.array(z.string()),
  waitlist: z.array(z.string()),
})
export type CutPreview = z.infer<typeof cutPreviewSchema>
