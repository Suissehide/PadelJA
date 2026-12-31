import { z } from 'zod'
import { matchFormatSchema, matchStatusSchema } from './enums'
import { matchScoreSchema } from './models'

export const generateDrawSchema = z.object({
  format: z.enum(['TDL', 'TEE', 'TMC']),
  /** Le JAP confirme un format qui ne garantit pas le minimum de matchs du règlement (PJA-117). */
  confirm: z.boolean().default(false),
})

export const setMatchScoreSchema = z.object({
  score: matchScoreSchema.min(1),
  /** Version lue avant la saisie : refusée si quelqu'un a modifié le match entre-temps. */
  version: z.number().int().min(0),
  /** UUID de l'opération côté app : un rejeu ne crée pas de doublon. */
  operationId: z.string().min(8).max(64),
  /** Heure de l'appareil à la saisie (PJA-89). */
  at: z.iso.datetime().optional(),
})

export const drawMatchSchema = z.object({
  id: z.string(),
  round: z.number().int(),
  order: z.number().int(),
  section: z.string(),
  /** Format joué : celui de l'épreuve, relevé au minimum du tour ou forcé par le JAP. */
  matchFormat: z.string(),
  label: z.string(),
  teamAId: z.string().nullable(),
  teamBId: z.string().nullable(),
  teamA: z.string().nullable(),
  teamB: z.string().nullable(),
  status: matchStatusSchema,
  score: matchScoreSchema.nullable(),
  winnerId: z.string().nullable(),
  /** Motif d'un W.O., abandon ou disqualification. */
  walkover: z.string().nullable(),
  version: z.number().int(),
  /** Créneau et piste au planning, s'ils sont fixés. */
  scheduledAt: z.string().nullable().optional(),
  court: z.string().nullable().optional(),
})

export const drawViewSchema = z.object({
  stageId: z.string(),
  /** Format de match FFT de l'épreuve (contrôle du score à la saisie). */
  matchFormat: z.string(),
  format: z.string(),
  size: z.number().int(),
  seed: z.string(),
  matches: z.array(drawMatchSchema),
  /** Format de chaque tour (PJA-137) : `min` = minimum du cahier des charges, null si aucun. */
  rounds: z.array(
    z.object({
      section: z.string(),
      label: z.string(),
      matchFormat: z.string(),
      min: z.string().nullable(),
      /** Un match du tour est lancé ou joué : le format ne change plus. */
      locked: z.boolean(),
    }),
  ),
  /** Rangs déjà fixés (paire → rang). */
  places: z.array(z.object({ teamId: z.string(), label: z.string(), place: z.number().int() })),
  /**
   * Tirage en direct (PJA-90) : paires révélées dans l'ordre d'entrée (`shown` sur `total`) ; `pots` = fin de
   * chaque chapeau (2, 4, 8…). null hors tirage en direct. La vue publique masque les paires pas encore révélées.
   */
  reveal: z
    .object({
      shown: z.number().int(),
      total: z.number().int(),
      pots: z.array(z.number().int()),
      /** Paires révélées, dans l'ordre, avec leur poids (transparence). */
      teams: z.array(
        z.object({
          teamId: z.string(),
          label: z.string(),
          weight: z.number().nullable(),
          slot: z.number().int(),
        }),
      ),
    })
    .nullable()
    .optional(),
})

/** Format d'un tour choisi par le JAP ; sous le minimum FFT, il confirme (PJA-137). */
export const roundFormatSchema = z.object({
  section: z.string().regex(/^\d+-\d+$/),
  matchFormat: matchFormatSchema,
  confirm: z.boolean().default(false),
})

/** Geste du JAP pendant le tirage en direct (PJA-90). */
export const drawRevealSchema = z.object({
  action: z.enum(['start', 'next', 'pot', 'all', 'stop']),
})

export const matchEventSchema = z.object({
  id: z.string(),
  type: z.string(),
  payload: z.unknown(),
  userName: z.string().nullable(),
  createdAt: z.iso.datetime(),
})

export type DrawView = z.infer<typeof drawViewSchema>
export type DrawMatch = z.infer<typeof drawMatchSchema>

const operation = {
  version: z.number().int().min(0),
  operationId: z.string().min(8).max(64),
  /** Heure de l'appareil au moment du geste (PJA-89) : conservée hors ligne, recalée à la synchro. */
  at: z.iso.datetime().optional(),
}

/** W.O., abandon (score partiel conservé) ou disqualification sur un match. */
export const walkoverSchema = z.object({
  ...operation,
  winner: z.enum(['a', 'b']),
  kind: z.enum(['WALKOVER', 'RETIREMENT', 'DISQUALIFIED']),
  justified: z.boolean(),
  reason: z.string().trim().max(200).optional(),
  partialScore: matchScoreSchema.optional(),
})
/** Match non disputé (météo, incident) ou annulation d'un résultat / W.O. : retour à « à jouer ». */
export const matchOperationSchema = z.object(operation)

/** Lancement d'un match sur une piste. */
export const startMatchSchema = z.object({
  ...operation,
  courtId: z.string(),
  /** Lancement confirmé malgré un repos FFT insuffisant : motif tracé dans le journal. */
  underRest: z.string().max(200).optional(),
  /** 3 balles neuves sorties pour ce match : une boîte comptée si aucune ne l'était (PJA-137). */
  newBalls: z.boolean().optional(),
})

/** Forfait d'une paire pour la suite de l'épreuve. */
export const forfeitSchema = z.object({
  teamId: z.string(),
  justified: z.boolean(),
  reason: z.string().trim().max(200).optional(),
})
export const forfeitResultSchema = z.object({ walkovers: z.number().int() })

export const WALKOVER_KIND_LABEL = {
  WALKOVER: 'W.O.',
  RETIREMENT: 'Abandon',
  DISQUALIFIED: 'Disqualification',
} as const

export const rankingRowSchema = z.object({
  teamId: z.string(),
  from: z.number().int(),
  to: z.number().int(),
  points: z.number().int(),
  status: z.string(),
  players: z.array(
    z.object({
      licence: z.string(),
      lastName: z.string(),
      firstName: z.string(),
      birthYear: z.number().int().nullable(),
      hideName: z.boolean(),
    }),
  ),
})
export const tournamentRankingSchema = z.object({
  events: z.array(
    z.object({
      eventId: z.string(),
      label: z.string(),
      pairs: z.number().int(),
      rows: z.array(rankingRowSchema),
      /** Contrôles bloquants avant l'export. */
      problems: z.array(z.string()),
    }),
  ),
  exportedAt: z.iso.datetime().nullable(),
})
export const rankingExportSchema = z.object({ fileName: z.string(), content: z.string() })

export type TournamentRanking = z.infer<typeof tournamentRankingSchema>

// ---------- Score saisi par les joueurs via le QR du match (PJA-62) ----------

export const scoreSheetsSchema = z.array(
  z.object({
    matchId: z.string(),
    label: z.string(),
    eventLabel: z.string(),
    teamA: z.string(),
    teamB: z.string(),
    court: z.string().nullable(),
    scheduledAt: z.string().nullable(),
    url: z.string(),
    /** QR en PNG (data URL), prêt pour l'impression. */
    qr: z.string(),
  }),
)
export const playerScoreViewSchema = z.object({
  tournament: z.string(),
  eventLabel: z.string(),
  label: z.string(),
  teamA: z.string(),
  teamB: z.string(),
  format: z.string(),
  status: z.string(),
  score: matchScoreSchema.nullable(),
  proposedScore: matchScoreSchema.nullable(),
  proposedBy: z.enum(['A', 'B']).nullable(),
  dispute: z.boolean(),
})
export const proposeScoreSchema = z.object({
  side: z.enum(['A', 'B']),
  score: matchScoreSchema.min(1),
})
export const proposeScoreResultSchema = z.object({
  status: z.enum(['PENDING', 'VALIDATED', 'DISPUTED']),
})
export const pendingScoresSchema = z.array(
  z.object({
    matchId: z.string(),
    version: z.number().int(),
    label: z.string(),
    teamA: z.string(),
    teamB: z.string(),
    score: matchScoreSchema,
    proposedBy: z.enum(['A', 'B']),
    dispute: z.boolean(),
  }),
)

// ---------- Rapport du JA et note de frais (PJA-64) ----------

export const incidentInputSchema = z.object({
  kind: z.enum(['INCIDENT', 'DISPUTE']),
  text: z.string().trim().min(1).max(1000),
  matchId: z.string().optional(),
  teamId: z.string().optional(),
})
export const expenseLineSchema = z.object({
  label: z.string().trim().min(1).max(80),
  quantity: z.number().min(0).max(10_000),
  unitCents: z.number().int().min(0).max(1_000_000),
})
export const jaExpensesSchema = z.object({ lines: z.array(expenseLineSchema).max(30) })
/** Barème de départ, réglable par le JAP. */
export const DEFAULT_JA_EXPENSES: z.infer<typeof jaExpensesSchema> = {
  lines: [
    { label: 'Indemnité journalière', quantity: 0, unitCents: 0 },
    { label: 'Déplacement (km)', quantity: 0, unitCents: 0 },
    { label: 'Repas', quantity: 0, unitCents: 0 },
  ],
}
export const jaReportSchema = z.object({
  tournament: z.string(),
  club: z.string(),
  dates: z.string(),
  homologation: z.string().nullable(),
  referee: z.string(),
  incidents: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(['INCIDENT', 'DISPUTE']),
      text: z.string(),
      at: z.string(),
      context: z.string(),
    }),
  ),
  forfeits: z.array(
    z.object({
      event: z.string(),
      team: z.string(),
      justified: z.boolean(),
      reason: z.string().nullable(),
      at: z.string(),
    }),
  ),
  expenses: jaExpensesSchema,
  /** Balles (PJA-93) : estimation réglementaire, boîtes ouvertes, coût. */
  balls: z
    .object({
      estimate: z.number().int(),
      opened: z.number().int(),
      costCents: z.number().int().nullable(),
    })
    .optional(),
})
export type JaReport = z.infer<typeof jaReportSchema>

// ---------- Placement manuel dans le tableau (PJA-88) ----------

/** Échange de deux places (`with`) ou pose d'une paire non placée (`teamId`) ; l'occupant devient non placé. */
export const drawMoveSchema = z
  .object({
    operationId: z.string().min(8).max(64),
    slot: z.number().int().min(0),
    with: z.number().int().min(0).optional(),
    teamId: z.string().optional(),
    /** Confirmation explicite pour toucher un match appelé ou en cours. */
    confirm: z.boolean().optional(),
  })
  .refine(
    (v) => (v.with === undefined) !== (v.teamId === undefined),
    'Indique une place ou une paire',
  )
export const drawUndoSchema = z.object({ operationId: z.string().min(8).max(64) })
export const drawMoveResultSchema = z.object({
  draw: drawViewSchema,
  /** Places du tableau dans l'ordre (null = exempt). */
  slots: z.array(
    z.object({
      slot: z.number().int(),
      teamId: z.string().nullable(),
      label: z.string().nullable(),
    }),
  ),
  /** Paires inscrites hors du tableau (à placer). */
  unplaced: z.array(z.object({ teamId: z.string(), label: z.string() })),
  warnings: z.array(z.string()),
})
export const drawMoveLogSchema = z.object({
  id: z.string(),
  kind: z.enum(['move', 'undo']),
  summary: z.string(),
  userName: z.string().nullable(),
  createdAt: z.iso.datetime(),
})
export type DrawMoveResult = z.infer<typeof drawMoveResultSchema>

/** Correction manuelle des heures d'un match par le JAP (PJA-89). */
export const matchTimesSchema = z
  .object({ startedAt: z.iso.datetime(), finishedAt: z.iso.datetime().nullable() })
  .refine((v) => !v.finishedAt || v.finishedAt > v.startedAt, {
    message: 'La fin précède le début',
    path: ['finishedAt'],
  })

// ---------- Tirage certifié (PJA-114) ----------

export const drawProofPairSchema = z.object({
  seed: z.number().int(),
  teamId: z.string(),
  label: z.string(),
  weight: z.number().int().nullable(),
})
export type DrawProofPair = z.infer<typeof drawProofPairSchema>
export type DrawProofInput = {
  eventId: string
  format: string
  size: number
  drawSeed: string
  generatedAt: string
  pairs: DrawProofPair[]
}
/** Texte canonique dont l'empreinte SHA-256 certifie le tirage : mêmes entrées, même texte, partout. */
export const drawProofText = (p: DrawProofInput) =>
  JSON.stringify([
    p.eventId,
    p.format,
    p.size,
    p.drawSeed,
    p.generatedAt,
    [...p.pairs].sort((a, b) => a.seed - b.seed).map((x) => [x.seed, x.teamId, x.label, x.weight]),
  ])
export const drawProofSchema = z.object({
  event: z.string(),
  eventId: z.string(),
  format: z.string(),
  size: z.number().int(),
  drawSeed: z.string(),
  generatedAt: z.string(),
  fingerprint: z.string(),
  pairs: z.array(drawProofPairSchema),
  /** Placement publié aujourd'hui (identifiants de paires, null = exempt). */
  placement: z.array(z.string().nullable()),
  /** Empreinte recalculée sur les paires actuelles : différente si une paire a changé après le tirage. */
  currentFingerprint: z.string(),
})
export type DrawProof = z.infer<typeof drawProofSchema>
