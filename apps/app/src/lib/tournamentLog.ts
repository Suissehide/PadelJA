import { STATUS_LABEL, type TournamentLog, type TournamentStatus } from '@padelja/shared'

/** Phrase du journal du tournoi : « {qui} {fait quoi} ». */
export const logText = (l: TournamentLog) => {
  const d = (l.details ?? {}) as Record<string, string>
  switch (l.action) {
    case 'created':
      return 'a créé le tournoi'
    case 'status':
      return `a passé le tournoi en « ${STATUS_LABEL[d.to as TournamentStatus] ?? d.to} »`
    case 'duplicated':
      return `a créé ce tournoi en dupliquant ${d.from}`
    case 'duplicated.to':
      return `a dupliqué le tournoi (${d.code})`
    case 'event.created':
      return `a ajouté l'épreuve ${d.category}`
    case 'event.updated':
      return 'a modifié une épreuve'
    case 'event.deleted':
      return 'a supprimé une épreuve'
    case 'referee.invited':
      return `a invité ${d.email} comme adjoint`
    case 'referee.joined':
      return 'a rejoint l’arbitrage'
    case 'referee.removed':
      return 'a retiré un adjoint'
    case 'match.STARTED':
    case 'match.STARTED_UNDER_REST':
      return `a lancé ${d.match}`
    case 'match.SCORE':
      return `a saisi le score de ${d.match}`
    case 'match.SCORE_CORRECTED':
      return `a corrigé le score de ${d.match}`
    case 'match.WALKOVER':
    case 'match.WALKOVER_AUTO':
      return `a déclaré un forfait (${d.match})`
    case 'match.RESET':
    case 'match.WALKOVER_CANCELLED':
      return `a annulé le résultat de ${d.match}`
    case 'event.cancelled':
      return `a annulé une épreuve (${d.withdrawn} paires désistées, ${d.refunded} remboursements)`
    case 'registration.online':
      return 'a inscrit une paire en ligne'
    case 'registration.created':
      return 'a inscrit une paire'
    case 'registration.withdrawn':
      return 'a désisté une paire'
    case 'payment.refunded':
      return 'a remboursé un paiement'
    case 'draw.generated':
      return 'a généré un tableau'
    case 'pools.generated':
      return 'a généré les poules'
    case 'convocations.sent':
      return 'a envoyé les convocations'
    case 'ranking.exported':
      return 'a exporté le classement vers MOJA'
    case 'tournament.deleted':
      return `a supprimé le tournoi${d.reason ? ` (motif : ${d.reason})` : ''}`
    case 'tournament.restored':
      return 'a restauré le tournoi'
    case 'tournament.restoreRequested':
      return 'a demandé la restauration du tournoi'
    default:
      return 'a modifié le tournoi'
  }
}

/** Ligne complète du journal ; une inscription en ligne n'a pas d'auteur connecté. */
export const logLine = (l: TournamentLog) =>
  !l.userName && l.action === 'registration.online'
    ? 'Une paire s’est inscrite en ligne'
    : `${l.userName ?? 'Quelqu’un'} ${logText(l)}`
