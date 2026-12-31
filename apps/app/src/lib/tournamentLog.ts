import {
  type MessageContent,
  messageText,
  STATUS_LABEL,
  type TournamentLog,
  type TournamentStatus,
} from '@padelja/shared'
import { getLocale, tr } from '@/lib/i18n'

const day = (iso = '') => iso && tr.date(iso, { day: 'numeric', month: 'long', timeZone: 'UTC' })

/** Phrase du journal du tournoi : « {qui} {fait quoi} ». */
export const logText = (l: TournamentLog) => {
  const d = (l.details ?? {}) as Record<string, string>
  switch (l.action) {
    case 'created':
      return tr('tournamentLog.creeTournoi')
    case 'status':
      return tr('tournamentLog.passeTournoi', {
        to: STATUS_LABEL[d.to as TournamentStatus] ?? d.to,
      })
    case 'duplicated':
      return tr('tournamentLog.creeCeTournoiDupliquant', { from: d.from })
    case 'duplicated.to':
      return tr('tournamentLog.dupliqueTournoi', { code: d.code })
    case 'event.created':
      return tr('tournamentLog.ajouteEpreuve', { category: d.category })
    case 'event.updated':
      return tr('tournamentLog.modifieEpreuve')
    case 'event.deleted':
      return tr('tournamentLog.supprimeEpreuve')
    case 'referee.invited':
      return tr('tournamentLog.inviteCommeAdjoint', { email: d.email })
    case 'referee.joined':
      return tr('tournamentLog.rejointArbitrage')
    case 'referee.removed':
      return tr('tournamentLog.retireAdjoint')
    case 'match.STARTED':
    case 'match.STARTED_UNDER_REST':
      return tr('tournamentLog.lance', { match: d.match })
    case 'match.SCORE':
      return tr('tournamentLog.saisiScore', { match: d.match })
    case 'match.SCORE_CORRECTED':
      return tr('tournamentLog.corrigeScore', { match: d.match })
    case 'match.WALKOVER':
    case 'match.WALKOVER_AUTO':
      return tr('tournamentLog.declareForfait', { match: d.match })
    case 'match.RESET':
    case 'match.WALKOVER_CANCELLED':
      return tr('tournamentLog.annuleResultat', { match: d.match })
    case 'event.cancelled':
      return tr('tournamentLog.annuleEpreuvePairesDesistees', {
        withdrawn: d.withdrawn,
        refunded: d.refunded,
      })
    case 'tournament.cancelled':
      return tr('tournamentLog.annuleTournoi', {
        withdrawn: d.withdrawn,
        refunded: d.refunded,
        reason: d.reason,
      })
    case 'tournament.postponed':
      return tr('tournamentLog.reporteTournoi', {
        from: day(d.from),
        to: day(d.to),
        reason: d.reason,
      })
    case 'players.notified':
      return tr('tournamentLog.previentJoueurs', { emails: d.emails, sms: d.sms })
    case 'registration.online':
      return tr('tournamentLog.inscritPaireLigne')
    case 'registration.created':
      return tr('tournamentLog.inscritPaire')
    case 'registration.withdrawn':
      return tr('tournamentLog.desistePaire')
    case 'payment.refunded':
      return tr('tournamentLog.remboursePaiement')
    case 'draw.generated':
      return tr('tournamentLog.genereTableau')
    case 'draw.format':
      return tr('tournamentLog.changeFormatTour', { matchFormat: d.matchFormat })
    case 'fft.rules':
      return tr('tournamentLog.regleReglesFft')
    case 'pools.generated':
      return tr('tournamentLog.generePoules')
    case 'convocations.sent':
      return tr('tournamentLog.envoyeConvocations')
    case 'message.sent':
      return tr('tournamentLog.prevenuJoueurs', {
        text: messageText(l.details as MessageContent, getLocale()),
      })
    case 'message.bannerRemoved':
      return tr('tournamentLog.retireBandeau')
    case 'ranking.exported':
      return tr('tournamentLog.exporteClassementVersMoja')
    case 'tournament.deleted':
      return tr('tournamentLog.supprimeTournoi', {
        reason: d.reason ? tr('tournamentLog.motif', { reason: d.reason }) : '',
      })
    case 'tournament.restored':
      return tr('tournamentLog.restaureTournoi')
    case 'tournament.restoreRequested':
      return tr('tournamentLog.demandeRestaurationTournoi')
    default:
      return tr('tournamentLog.modifieTournoi')
  }
}

/** Ligne complète du journal ; une inscription en ligne n'a pas d'auteur connecté. */
export const logLine = (l: TournamentLog) =>
  !l.userName && l.action === 'registration.online'
    ? tr('tournamentLog.paireEstInscriteLigne')
    : l.action === 'postpone.confirmed'
      ? tr('tournamentLog.joueurConfirmeDate')
      : `${l.userName ?? tr('tournamentLog.quelqu')} ${logText(l)}`
