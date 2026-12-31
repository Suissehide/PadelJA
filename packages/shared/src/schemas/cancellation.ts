import { z } from 'zod'

// ---------- Annuler ou reporter (PJA-125) ----------

const reason = z.string().trim().min(3).max(200)
/** SMS en plus de l'e-mail : 1 crédit du club par joueur. */
const sms = z.boolean().default(false)

export const cancelSchema = z.object({
  /** Motif montré aux joueurs (e-mail et page publique). */
  reason,
  sms,
})

export const postponeSchema = z
  .object({
    startsOn: z.iso.date(),
    /** Absente : le tournoi garde sa durée. */
    endsOn: z.iso.date().optional(),
    reason,
    sms,
  })
  .refine((v) => !v.endsOn || v.startsOn <= v.endsOn, {
    message: 'La fin précède le début',
    path: ['endsOn'],
  })

/** Réponse immédiate : les remboursements et les messages partent ensuite en tâche de fond. */
export const cancelResultSchema = z.object({
  /** Inscriptions désistées. */
  withdrawn: z.number().int(),
  /** Paiements en ligne mis en remboursement. */
  refunding: z.number().int(),
})
export const postponeResultSchema = z.object({
  /** Inscriptions gardées, invitées à confirmer la nouvelle date. */
  asked: z.number().int(),
})

/** Réponse d'un joueur au report : `false` désiste la paire. */
export const postponeAnswerSchema = z.object({ keep: z.boolean() })

/** Bilan d'une annulation ou d'un report, relu pendant que les remboursements avancent. */
export const cancellationReportSchema = z.object({
  cancelled: z.object({ at: z.iso.datetime(), reason: z.string().nullable() }).nullable(),
  postponed: z
    .object({
      at: z.iso.datetime(),
      from: z.iso.date(),
      reason: z.string().nullable(),
      confirmed: z.number().int(),
      waiting: z.number().int(),
      withdrawn: z.number().int(),
      /** Joueurs sans réponse : leur place est gardée. */
      waitingPlayers: z.array(z.object({ player: z.string(), event: z.string() })),
    })
    .nullable(),
  /** Messages envoyés à la dernière annulation ou au dernier report ; null tant qu'ils partent. */
  notice: z
    .object({
      emails: z.number().int(),
      emailsFailed: z.number().int(),
      sms: z.number().int(),
      noCredits: z.boolean(),
      /** Paires sans e-mail ni téléphone : à prévenir autrement. */
      unreachable: z.array(z.string()),
    })
    .nullable(),
  refunds: z.object({
    total: z.number().int(),
    done: z.number().int(),
    pending: z.number().int(),
    refundedCents: z.number().int(),
    /** Refusés par Stripe : à relancer. */
    failed: z.array(
      z.object({
        paymentId: z.string(),
        team: z.string(),
        amountCents: z.number().int(),
        error: z.string(),
      }),
    ),
  }),
  /** Encaissé sur place : à rendre de la main à la main, puis à noter dans la caisse. */
  onSite: z.object({ payments: z.number().int(), cents: z.number().int() }),
})

export type CancellationReport = z.infer<typeof cancellationReportSchema>
