import { Button, Choices, colors, Field, fonts, useToastError } from '@padelja/design-system'
import type { CourtClosure, ScheduleView } from '@padelja/shared'
import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'
import { tr } from '@/lib/i18n'

const QUARTER = /^([01]\d|2[0-3]):(00|15|30|45)$|^24:00$/

/** Indisponibilités des pistes préparées avant le tournoi (PJA-119), au quart d'heure, dupliquables sur tous les jours. */
export function CourtClosures({
  tournamentId,
  view,
  days,
  onSaved,
}: {
  tournamentId: string
  view: ScheduleView
  days: string[]
  onSaved: (v: ScheduleView) => void
}) {
  const [form, setForm] = useState({
    courtId: '',
    date: days[0] ?? '',
    from: '12:00',
    to: '14:00',
    all: 'no',
  })
  const [, setError] = useToastError()
  const court = (id: string) => view.courts.find((c) => c.id === id)?.name ?? id

  async function save(closures: CourtClosure[]) {
    const res = await api.PUT('/tournaments/{tournamentId}/schedule/court-closures', {
      params: { path: { tournamentId } },
      body: { closures },
    })
    if (res.data) {
      setError(null)
      onSaved(res.data)
    } else setError(errorMessage(res.error))
  }

  function add() {
    if (!form.courtId) return setError(tr('courtClosures.choisisPiste'))
    if (!QUARTER.test(form.from) || !QUARTER.test(form.to) || form.from >= form.to)
      return setError(tr('courtClosures.heuresQuartHeureEx'))
    const dates = form.all === 'yes' ? days : [form.date]
    save([
      ...view.courtClosures,
      ...dates.map((date) => ({ courtId: form.courtId, date, from: form.from, to: form.to })),
    ])
  }

  return (
    <View style={styles.box}>
      <Text style={styles.h}>{tr('courtClosures.indisponibilitesPistes')}</Text>
      {view.courtClosures.map((c, i) => (
        <View key={`${c.courtId}-${c.date}-${c.from}`} style={styles.row}>
          <Text style={[styles.label, styles.grow]}>
            {court(c.courtId)} · {c.date} · {c.from}-{c.to}
          </Text>
          <Button
            label={tr('ja.retirer')}
            variant="discret"
            onPress={() => save(view.courtClosures.filter((_, k) => k !== i))}
          />
        </View>
      ))}
      <Choices
        options={view.courts.map((c) => ({ value: c.id, label: c.name }))}
        value={form.courtId || null}
        onChange={(courtId) => setForm({ ...form, courtId })}
      />
      {days.length > 1 ? (
        <Choices
          options={days.map((d) => ({ value: d, label: `${d.slice(8)}/${d.slice(5, 7)}` }))}
          value={form.date}
          onChange={(date) => setForm({ ...form, date })}
        />
      ) : null}
      <View style={styles.row}>
        <View style={styles.grow}>
          <Field
            label={tr('courtClosures.hhMm')}
            value={form.from}
            onChangeText={(from) => setForm({ ...form, from })}
          />
        </View>
        <View style={styles.grow}>
          <Field
            label={tr('courtClosures.hhMm2')}
            value={form.to}
            onChangeText={(to) => setForm({ ...form, to })}
          />
        </View>
      </View>
      {days.length > 1 ? (
        <Choices
          options={[
            { value: 'no', label: tr('courtClosures.ceJour') },
            { value: 'yes', label: tr('courtClosures.tousJoursTournoi') },
          ]}
          value={form.all}
          onChange={(all) => setForm({ ...form, all })}
        />
      ) : null}
      <Button label={tr('courtClosures.ajouterIndisponibilite')} variant="contour" onPress={add} />
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: 8 },
  h: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.encre },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  grow: { flex: 1 },
  label: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.encre },
})
