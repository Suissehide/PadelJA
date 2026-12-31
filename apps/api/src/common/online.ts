/**
 * Tournoi visible des joueurs : ni brouillon, ni annulé, ni à la corbeille. Sinon les routes publiques
 * répondent 404 et la page demande `state`, qui dit pourquoi.
 */
export function isOnline<T extends { status: string; deletedAt: Date | null }>(
  t: T | null | undefined,
): t is T {
  return !!t && t.status !== 'DRAFT' && t.status !== 'CANCELLED' && !t.deletedAt
}
