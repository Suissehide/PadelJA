import { z } from 'zod'

/** Toutes les heures sont en minutes depuis une origine commune (ex. minuit du premier jour). */
const minute = z.number().int()
export const intervalSchema = z.object({ from: minute, to: minute })

export const scheduleInputSchema = z.object({
  /** Plages de jeu, une par jour : un match ne déborde jamais d'une plage. */
  days: z.array(intervalSchema).min(1),
  courts: z
    .array(
      z.object({
        id: z.string(),
        /** Court central : finales en priorité. */
        central: z.boolean().optional(),
        unavailable: z.array(intervalSchema).optional(),
      }),
    )
    .min(1),
  /** Dans l'ordre de priorité (tour par tour) : l'ordre sert de départage. */
  matches: z.array(
    z.object({
      id: z.string(),
      /** Paires connues (0 à 2) ; les autres sortent des matchs de `after`. */
      teams: z.array(z.string()).max(2),
      durationMin: z.number().int().positive(),
      /** Repos minimum des paires après ce match. */
      restMin: z.number().int().nonnegative(),
      /** Matchs qui doivent être finis avant (tour précédent, sortants de poule). */
      after: z.array(z.string()).optional(),
      final: z.boolean().optional(),
      /** Match lancé ou verrouillé : jamais déplacé. */
      locked: z.object({ courtId: z.string(), start: minute }).optional(),
    }),
  ),
  maxMatchesPerDay: z.number().int().positive().optional(),
  teamUnavailable: z.record(z.string(), z.array(intervalSchema)).optional(),
  /** Recalcul incrémental : rien de nouveau n'est placé avant cet instant. */
  now: minute.optional(),
})

export const violationSchema = z.object({
  kind: z.enum(['NO_SLOT', 'LOCKED_CONFLICT', 'UNKNOWN_DEPENDENCY']),
  matchId: z.string(),
  severity: z.enum(['error', 'warning']),
  message: z.string(),
})

export const scheduleOutputSchema = z.object({
  slots: z.array(
    z.object({ matchId: z.string(), courtId: z.string(), start: minute, end: minute }),
  ),
  /** Heure de fin estimée (fin du dernier match placé). */
  end: minute.nullable(),
  violations: z.array(violationSchema),
})

export type Interval = z.infer<typeof intervalSchema>
export type ScheduleInput = z.infer<typeof scheduleInputSchema>
export type ScheduleOutput = z.infer<typeof scheduleOutputSchema>
export type Violation = z.infer<typeof violationSchema>
