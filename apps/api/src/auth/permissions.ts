import type { ClubRole, RefereeRole } from '../generated/prisma/client'

/** Le JAP principal a tous les droits de l'adjoint. */
const RANK: Record<RefereeRole, number> = { ASSISTANT: 1, JAP: 2 }

/**
 * Droit d'agir sur un tournoi. `required` : rôles acceptés par la route (le plus faible suffit).
 * L'admin du club organisateur a les droits du JAP principal.
 */
export function canActOnTournament(
  required: RefereeRole[],
  refereeRole: RefereeRole | null,
  clubRoles: ClubRole[],
): boolean {
  if (clubRoles.includes('ADMIN')) return true
  if (!refereeRole) return false
  const minimum = Math.min(...required.map((r) => RANK[r]))
  return RANK[refereeRole] >= minimum
}
