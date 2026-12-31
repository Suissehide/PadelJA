import { Checkbox, ConfirmDialog, Field } from '@padelja/design-system'
import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import { tr } from '@/lib/i18n'

type Reason = { reason: string; sms: boolean }

/** Motif montré aux joueurs et SMS facultatif ; remis à zéro à chaque ouverture. */
function useReason(tournamentId: string, open: boolean) {
  const [value, setValue] = useState<Reason>({ reason: '', sms: false })
  const [credits, setCredits] = useState(0)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!open) return
    setValue({ reason: '', sms: false })
    api
      .GET('/tournaments/{tournamentId}/match-calls', { params: { path: { tournamentId } } })
      .then(({ data }) => setCredits(data?.credits ?? 0))
  }, [open, tournamentId])
  const fields = (
    <>
      <Field
        label={tr('cancel.reason')}
        value={value.reason}
        onChangeText={(reason) => setValue({ ...value, reason })}
        placeholder={tr('cancel.reasonExample')}
        maxLength={200}
      />
      {credits ? (
        <Checkbox
          checked={value.sms}
          onChange={(sms) => setValue({ ...value, sms })}
          label={tr('cancel.sms')}
          detail={tr('cancel.smsDetail', { credits })}
        />
      ) : null}
    </>
  )
  /** Un seul envoi à la fois : le bouton reste éteint jusqu'à la réponse. */
  const run = (send: (r: Reason) => Promise<unknown>) => async () => {
    setBusy(true)
    await send({ ...value, reason: value.reason.trim() })
    setBusy(false)
  }
  return { fields, run, ready: value.reason.trim().length >= 3 && !busy }
}

/** Annuler un tournoi ou une épreuve : conséquences, motif, SMS. */
export function CancelDialog({
  tournamentId,
  open,
  title,
  text,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  tournamentId: string
  open: boolean
  title: string
  text: string
  confirmLabel: string
  onConfirm: (r: Reason) => Promise<unknown>
  onClose: () => void
}) {
  const { fields, run, ready } = useReason(tournamentId, open)
  return (
    <ConfirmDialog
      open={open}
      title={title}
      message={text}
      confirmLabel={confirmLabel}
      cancelLabel={tr('common.back')}
      disabled={!ready}
      onConfirm={run(onConfirm)}
      onClose={onClose}
    >
      {fields}
    </ConfirmDialog>
  )
}

/** Reporter un tournoi : nouvelle date de début, le tournoi garde sa durée. */
export function PostponeDialog({
  tournamentId,
  open,
  name,
  startsOn,
  drawn,
  onConfirm,
  onClose,
}: {
  tournamentId: string
  open: boolean
  name: string
  startsOn: string
  /** Tableaux déjà publiés : ils repassent en « inscriptions closes ». */
  drawn: boolean
  onConfirm: (r: Reason & { startsOn: string }) => Promise<unknown>
  onClose: () => void
}) {
  const { fields, run, ready } = useReason(tournamentId, open)
  const [date, setDate] = useState('')
  useEffect(() => {
    if (!open) return
    const next = new Date(`${startsOn}T00:00:00Z`)
    next.setUTCDate(next.getUTCDate() + 7)
    setDate(next.toISOString().slice(0, 10))
  }, [open, startsOn])
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(date) && date !== startsOn
  return (
    <ConfirmDialog
      open={open}
      title={tr('cancel.postponeTitle', { name })}
      message={`${tr('cancel.postponeText')}${drawn ? ` ${tr('cancel.drawsText')}` : ''}`}
      confirmLabel={tr('cancel.postpone')}
      danger={false}
      disabled={!ready || !valid}
      onConfirm={run((r) => onConfirm({ ...r, startsOn: date }))}
      onClose={onClose}
    >
      <Field
        label={tr('cancel.newStart')}
        value={date}
        onChangeText={setDate}
        placeholder={tr('ja.aaaaMmJj')}
        hint={tr('cancel.keepsLength')}
      />
      {fields}
    </ConfirmDialog>
  )
}
