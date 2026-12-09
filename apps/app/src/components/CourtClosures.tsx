import { Button, Choices, colors, Field, fonts } from '@padelja/design-system'
import type { CourtClosure, ScheduleView } from '@padelja/shared'
import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'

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
  const [error, setError] = useState<string | null>(null)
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
    if (!form.courtId) return setError('Choisis une piste')
    if (!QUARTER.test(form.from) || !QUARTER.test(form.to) || form.from >= form.to)
      return setError('Heures au quart d’heure, ex. 12:00 et 14:15')
    const dates = form.all === 'yes' ? days : [form.date]
    save([
      ...view.courtClosures,
      ...dates.map((date) => ({ courtId: form.courtId, date, from: form.from, to: form.to })),
    ])
  }

  return (
    <View style={styles.box}>
      <Text style={styles.h}>INDISPONIBILITÉS DES PISTES</Text>
      {view.courtClosures.map((c, i) => (
        <View key={`${c.courtId}-${c.date}-${c.from}`} style={styles.row}>
          <Text style={[styles.label, styles.grow]}>
            {court(c.courtId)} · {c.date} · {c.from}-{c.to}
          </Text>
          <Button
            label="Retirer"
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
            label="De (HH:MM)"
            value={form.from}
            onChangeText={(from) => setForm({ ...form, from })}
          />
        </View>
        <View style={styles.grow}>
          <Field
            label="À (HH:MM)"
            value={form.to}
            onChangeText={(to) => setForm({ ...form, to })}
          />
        </View>
      </View>
      {days.length > 1 ? (
        <Choices
          options={[
            { value: 'no', label: 'Ce jour' },
            { value: 'yes', label: 'Tous les jours du tournoi' },
          ]}
          value={form.all}
          onChange={(all) => setForm({ ...form, all })}
        />
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button label="Ajouter l’indisponibilité" variant="contour" onPress={add} />
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: 8 },
  h: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.encre },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  grow: { flex: 1 },
  label: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.encre },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})
