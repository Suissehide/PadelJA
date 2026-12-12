import { Button, Chip, Field, fonts, Meta, TextLink, useTheme } from '@padelja/design-system'
import { parseSlots } from '@padelja/scheduler'
import type { AvailabilitySlots } from '@padelja/shared'
import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

type Slot = { from: string; to: string }
type Exception = { date: string; slots: Slot[] }

const DAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
const EMPTY_WEEK: Slot[][] = [[], [], [], [], [], [], []]

/** « 18:00-20:00 » → « 18h-20h » ; « 22:30 » garde ses minutes. */
const hour = (t: string) =>
  t
    .replace(/^0(\d)/, '$1')
    .replace(':00', 'h')
    .replace(':', 'h')
const slotLabel = (s: Slot) => `${hour(s.from)}-${hour(s.to)}`

/** « 2027-02-06 » → « Sam. 6 février ». */
function dayLabel(date: string) {
  const d = new Date(`${date}T12:00:00`)
  if (Number.isNaN(d.getTime())) return date
  const s = d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** Saisie en ligne d'un créneau ou d'une exception : un ou deux champs et « Ajouter ». */
function AddInline({
  fields,
  onAdd,
  onCancel,
}: {
  fields: { label: string; placeholder: string }[]
  onAdd: (values: string[]) => string | null
  onCancel: () => void
}) {
  const [values, setValues] = useState(fields.map(() => ''))
  const [error, setError] = useState<string | null>(null)
  const submit = () => {
    const failure = onAdd(values)
    setError(failure)
  }
  return (
    <View style={styles.add}>
      {fields.map((f, i) => (
        <View key={f.label} style={styles.addField}>
          <Field
            label={f.label}
            value={values[i] ?? ''}
            onChangeText={(v) => setValues(values.map((x, k) => (k === i ? v : x)))}
            placeholder={f.placeholder}
            onSubmitEditing={submit}
            autoFocus={i === 0}
            error={i === fields.length - 1 ? error : null}
          />
        </View>
      ))}
      <View style={styles.addActions}>
        <Button label="Ajouter" variant="contour" onPress={submit} />
        <TextLink label="Annuler" onPress={onCancel} />
      </View>
    </View>
  )
}

/**
 * Disponibilités structurées (PJA-118) : semaine type (3 créneaux par jour au plus) et exceptions datées.
 * Rien de saisi : aucune contrainte ; dès qu'un jour a un créneau, un jour vide est indisponible.
 * Le planning des matchs en tient compte.
 */
export function AvailabilityEditor({
  value,
  onChange,
}: {
  value: AvailabilitySlots
  onChange: (v: AvailabilitySlots) => void
}) {
  const c = useTheme()
  const [week, setWeek] = useState<Slot[][]>(() => value?.week ?? EMPTY_WEEK)
  const [exceptions, setExceptions] = useState<Exception[]>(() => value?.exceptions ?? [])
  const [adding, setAdding] = useState<number | 'exception' | null>(null)

  const emit = (w: Slot[][], ex: Exception[]) => {
    setWeek(w)
    setExceptions(ex)
    onChange(w.some((d) => d.length) || ex.length ? { week: w, exceptions: ex } : null)
  }
  const constrained = week.some((d) => d.length)

  return (
    <View style={styles.box}>
      <Text style={[styles.h, { color: c.grisTexte }]}>CRÉNEAUX DISPONIBLES · SEMAINE TYPE</Text>
      <View style={[styles.week, { borderColor: c.encre, backgroundColor: c.blanc }]}>
        {DAYS.map((d, i) => {
          const slots = week[i] ?? []
          return (
            <View
              key={d}
              style={[styles.day, i > 0 && { borderTopWidth: 1, borderColor: '#DDDDDD' }]}
            >
              <View style={styles.dayRow}>
                <Text style={[styles.dayName, { color: c.encre }]}>{d}</Text>
                <View style={styles.chips}>
                  {slots.length ? (
                    slots.map((s, k) => (
                      <Chip
                        key={`${s.from}-${s.to}`}
                        label={slotLabel(s)}
                        onRemove={() =>
                          emit(
                            week.map((x, j) => (j === i ? x.filter((_, n) => n !== k) : x)),
                            exceptions,
                          )
                        }
                      />
                    ))
                  ) : (
                    <Chip label={constrained ? 'Indisponible' : 'Libre'} muted />
                  )}
                </View>
                {slots.length < 3 && adding !== i ? (
                  <TextLink label="+ Créneau" onPress={() => setAdding(i)} />
                ) : null}
              </View>
              {adding === i ? (
                <AddInline
                  fields={[{ label: `Créneau du ${d.toLowerCase()}.`, placeholder: '18h-20h' }]}
                  onCancel={() => setAdding(null)}
                  onAdd={([text]) => {
                    const parsed = parseSlots(text ?? '')
                    if (!parsed.length) return 'Format attendu : 18h-20h'
                    emit(
                      week.map((x, j) => (j === i ? [...x, ...parsed].slice(0, 3) : x)),
                      exceptions,
                    )
                    setAdding(null)
                    return null
                  }}
                />
              ) : null}
            </View>
          )
        })}
      </View>

      <Text style={[styles.h, { color: c.grisTexte }]}>EXCEPTIONS</Text>
      {exceptions.map((e, k) => (
        <View
          key={e.date}
          style={[styles.exception, { borderColor: c.encre, backgroundColor: c.blanc }]}
        >
          <Text style={[styles.exDate, { color: c.encre }]}>{dayLabel(e.date)}</Text>
          <Text style={[styles.exSlots, { color: e.slots.length ? c.encre : c.alerte }]}>
            {e.slots.length ? `${e.slots.map(slotLabel).join(', ')} seulement` : 'Indisponible'}
          </Text>
          <TextLink
            label="Retirer"
            onPress={() =>
              emit(
                week,
                exceptions.filter((_, n) => n !== k),
              )
            }
          />
        </View>
      ))}
      {adding === 'exception' ? (
        <AddInline
          fields={[
            { label: 'Date (AAAA-MM-JJ)', placeholder: '2027-02-06' },
            { label: 'Créneaux (vide = indisponible)', placeholder: '14h-18h' },
          ]}
          onCancel={() => setAdding(null)}
          onAdd={([date, text]) => {
            const d = (date ?? '').trim()
            if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d)))
              return 'Date attendue : AAAA-MM-JJ'
            const slots = parseSlots(text ?? '')
            if ((text ?? '').trim() && !slots.length) return 'Format attendu : 14h-18h'
            emit(
              week,
              [...exceptions.filter((x) => x.date !== d), { date: d, slots }].sort((a, b) =>
                a.date.localeCompare(b.date),
              ),
            )
            setAdding(null)
            return null
          }}
        />
      ) : (
        <TextLink label="+ Ajouter une exception" onPress={() => setAdding('exception')} />
      )}
      <Meta>Aucun créneau saisi = aucune contrainte. Le planning en tient compte.</Meta>
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: 10 },
  h: { fontFamily: fonts.monoBold, fontSize: 11, letterSpacing: 0.5 },
  week: { borderWidth: 1.5 },
  day: { paddingVertical: 8, paddingHorizontal: 12, gap: 8 },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dayName: { width: 44, fontFamily: fonts.display, fontSize: 17, textTransform: 'uppercase' },
  chips: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  exception: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1.5,
  },
  exDate: { width: 160, fontFamily: fonts.monoBold, fontSize: 13 },
  exSlots: { flex: 1, fontFamily: fonts.monoMedium, fontSize: 13 },
  add: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 10 },
  addField: { flexGrow: 1, flexBasis: 160 },
  addActions: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52 },
})
