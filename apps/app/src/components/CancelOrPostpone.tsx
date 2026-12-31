import {
  Button,
  colors,
  fonts,
  Meta,
  rules,
  StatRow,
  useToastError,
  useToastSuccess,
} from '@padelja/design-system'
import {
  type CancellationReport,
  canCancelTournament,
  canPostponeTournament,
  type TournamentDetail,
} from '@padelja/shared'
import { router } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { CancelDialog, PostponeDialog } from '@/components/CancelDialogs'
import { api, errorMessage } from '@/lib/api'
import { tr } from '@/lib/i18n'

const longDay = (iso: string) =>
  tr.date(iso, {
    day: 'numeric',
    month: 'long',
    // Date seule (« 2027-03-06 ») : lue en UTC, sinon la veille s'affiche à l'ouest de Paris
    ...(iso.length === 10 && { timeZone: 'UTC' }),
  })

/** Annuler ou reporter un tournoi (PJA-125), et bilan des remboursements et des réponses. */
export function CancelOrPostpone({ t, onChange }: { t: TournamentDetail; onChange: () => void }) {
  const [report, setReport] = useState<CancellationReport | null>(null)
  const [dialog, setDialog] = useState<'cancel' | 'postpone' | null>(null)
  const [, setError] = useToastError()
  const [, setDone] = useToastSuccess()
  const params = { path: { tournamentId: t.id } }

  // Réservé au JAP : un adjoint n'a pas de bilan, la section reste cachée
  const load = useCallback(async () => {
    const { data } = await api.GET('/tournaments/{tournamentId}/cancellation', {
      params: { path: { tournamentId: t.id } },
    })
    setReport(data ?? null)
  }, [t.id])
  useEffect(() => {
    load()
  }, [load])

  // Remboursements et messages partent en tâche de fond : le bilan se relit tant qu'ils avancent
  const running = !!report && (report.refunds.pending > 0 || isSending(report))
  useEffect(() => {
    if (!running) return
    const timer = setInterval(load, 4000)
    return () => clearInterval(timer)
  }, [running, load])

  async function cancel(body: { reason: string; sms: boolean }) {
    const { error } = await api.POST('/tournaments/{tournamentId}/cancel', { params, body })
    if (error) return setError(errorMessage(error))
    setDialog(null)
    setDone(tr('cancel.done'))
    onChange()
    await load()
  }
  async function postpone(body: { startsOn: string; reason: string; sms: boolean }) {
    const { error } = await api.POST('/tournaments/{tournamentId}/postpone', { params, body })
    if (error) return setError(errorMessage(error))
    setDialog(null)
    setDone(tr('cancel.postponed'))
    onChange()
    await load()
  }
  async function retry() {
    const { data, error } = await api.POST('/tournaments/{tournamentId}/cancellation/retry', {
      params,
    })
    if (!data) return setError(errorMessage(error))
    setReport(data)
  }

  if (!report) return null
  const canCancel = canCancelTournament(t.status)
  const canPostpone = canPostponeTournament(t.status)
  const { cancelled, postponed } = report
  const shown =
    cancelled || postponed || report.refunds.total || report.onSite.payments || report.notice
  if (!canCancel && !shown) return null
  return (
    <>
      <Text style={styles.section}>{tr('cancel.section')}</Text>
      {cancelled ? (
        <Text style={styles.lead}>
          {tr('cancel.cancelledOn', {
            date: longDay(cancelled.at),
            reason: cancelled.reason ?? '',
          })}
        </Text>
      ) : postponed ? (
        <Text style={styles.lead}>
          {tr('cancel.postponedFrom', {
            date: longDay(postponed.from),
            reason: postponed.reason ?? '',
          })}
        </Text>
      ) : (
        <Meta>{tr('cancel.hint')}</Meta>
      )}
      {canCancel ? (
        <View style={styles.inline}>
          {canPostpone ? (
            <Button
              label={tr('cancel.postpone')}
              variant="contour"
              onPress={() => setDialog('postpone')}
            />
          ) : null}
          <Button
            label={tr('cancel.cancel')}
            variant="contour"
            onPress={() => setDialog('cancel')}
          />
        </View>
      ) : null}
      {shown ? <Report report={report} tournamentId={t.id} onRetry={retry} /> : null}
      <CancelDialog
        tournamentId={t.id}
        open={dialog === 'cancel'}
        title={tr('cancel.cancelTitle', { name: t.name })}
        text={tr('cancel.cancelText')}
        confirmLabel={tr('cancel.cancel')}
        onConfirm={cancel}
        onClose={() => setDialog(null)}
      />
      <PostponeDialog
        tournamentId={t.id}
        open={dialog === 'postpone'}
        name={t.name}
        startsOn={t.startsOn}
        drawn={t.status === 'DRAWS_PUBLISHED'}
        onConfirm={postpone}
        onClose={() => setDialog(null)}
      />
    </>
  )
}

/** Messages encore en route : au plus deux minutes après l'action, pour ne pas relire sans fin. */
const isSending = (r: CancellationReport) => {
  const at = r.cancelled?.at ?? r.postponed?.at
  return !r.notice && !!at && Date.now() - Date.parse(at) < 120_000
}

function Report({
  report: r,
  tournamentId,
  onRetry,
}: {
  report: CancellationReport
  tournamentId: string
  onRetry: () => void
}) {
  const { refunds, onSite, notice, postponed } = r
  const waiting = postponed?.waitingPlayers.map((p) => p.player).join(', ')
  return (
    <View style={styles.report}>
      <Text style={styles.kicker}>{tr('cancel.report')}</Text>
      {postponed ? (
        <StatRow
          title={tr('cancel.answers')}
          value={`${postponed.confirmed} / ${postponed.confirmed + postponed.waiting + postponed.withdrawn}`}
          detail={[
            tr('cancel.answersValue', {
              confirmed: postponed.confirmed,
              waiting: postponed.waiting,
              withdrawn: postponed.withdrawn,
            }),
            waiting && tr('cancel.waitingPlayers', { names: waiting }),
          ]
            .filter(Boolean)
            .join('\n')}
        />
      ) : null}
      {refunds.total ? (
        <StatRow
          title={tr('cancel.refunds')}
          value={tr.money(refunds.refundedCents)}
          bar={{ value: refunds.done, max: refunds.total }}
          detail={[
            tr('cancel.refundsValue', { done: refunds.done, total: refunds.total }),
            refunds.pending ? tr('cancel.refundsPending', { n: refunds.pending }) : '',
          ]
            .filter(Boolean)
            .join(' · ')}
        />
      ) : null}
      {refunds.failed.length ? (
        <View style={styles.alert}>
          <Text style={styles.alertText}>
            {tr('cancel.refundsFailed', { n: refunds.failed.length })}
          </Text>
          {refunds.failed.map((f) => (
            <Meta key={f.paymentId}>
              {f.team} · {tr.money(f.amountCents)}
              {f.error ? ` · ${f.error}` : ''}
            </Meta>
          ))}
          <View style={styles.inline}>
            <Button label={tr('cancel.retry')} onPress={onRetry} />
          </View>
        </View>
      ) : null}
      {onSite.payments ? (
        <>
          <StatRow
            title={tr('cancel.onSite')}
            value={tr.money(onSite.cents)}
            detail={tr('cancel.onSiteHint')}
          />
          <View style={styles.inline}>
            <Button
              label={tr('cancel.openCash')}
              variant="contour"
              onPress={() =>
                router.push({ pathname: '/caisse/[id]', params: { id: tournamentId } })
              }
            />
          </View>
        </>
      ) : null}
      {notice ? (
        <StatRow
          title={tr('cancel.messages')}
          value={String(notice.emails + notice.sms)}
          detail={[
            tr('cancel.messagesValue', { emails: notice.emails, sms: notice.sms }),
            notice.emailsFailed ? tr('cancel.emailsFailed', { n: notice.emailsFailed }) : '',
            notice.noCredits ? tr('cancel.noCredits') : '',
            notice.unreachable.length
              ? tr('cancel.unreachable', { names: notice.unreachable.join(', ') })
              : '',
          ]
            .filter(Boolean)
            .join('\n')}
        />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  section: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    letterSpacing: 0.7,
    color: colors.grisTexte,
    marginTop: 16,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
    paddingBottom: 8,
  },
  lead: { fontFamily: fonts.monoMedium, fontSize: 14, lineHeight: 20, color: colors.encre },
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  report: { gap: 8 },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.encre },
  alert: { gap: 8, padding: 12, borderWidth: rules.ligne, borderColor: colors.alerte },
  alertText: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.alerte },
})
