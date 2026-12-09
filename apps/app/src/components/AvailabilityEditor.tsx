import { colors, Field, fonts } from '@padelja/design-system'
import { formatSlots, parseSlots } from '@padelja/scheduler'
import type { AvailabilitySlots } from '@padelja/shared'
import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche']

const exceptionsText = (v: AvailabilitySlots) =>
  (v?.exceptions ?? [])
    .map((e) => `${e.date} : ${e.slots.length ? formatSlots(e.slots) : 'indisponible'}`)
    .join('\n')

/** Lit « 2027-02-06 : 9h-12h » ou « 2027-02-07 : indisponible », une ligne par jour. */
const parseExceptions = (text: string) =>
  text
    .split('\n')
    .map((line) => line.match(/(\d{4}-\d{2}-\d{2})\s*:?\s*(.*)/))
    .filter((m): m is RegExpMatchArray => !!m)
    .map(([, date, rest]) => ({ date: date as string, slots: parseSlots(rest ?? '') }))

/**
 * Disponibilités structurées (PJA-118) : semaine type (3 créneaux par jour au plus, ex. « 18h-20h, 21h-22h30 »)
 * et exceptions datées. Tout vide : aucune contrainte.
 */
export function AvailabilityEditor({
  value,
  onChange,
}: {
  value: AvailabilitySlots
  onChange: (v: AvailabilitySlots) => void
}) {
  const [week, setWeek] = useState(() => DAYS.map((_, i) => formatSlots(value?.week[i] ?? [])))
  const [exceptions, setExceptions] = useState(() => exceptionsText(value))

  const emit = (w: string[], ex: string) => {
    const parsed = { week: w.map(parseSlots), exceptions: parseExceptions(ex) }
    onChange(parsed.week.some((d) => d.length) || parsed.exceptions.length ? parsed : null)
  }

  return (
    <View style={styles.box}>
      <Text style={styles.h}>CRÉNEAUX DISPONIBLES, SEMAINE TYPE</Text>
      <Text style={styles.meta}>
        Ex. « 18h-20h, 21h-22h30 ». Jour vide : indisponible ce jour-là. Tout vide : pas de
        contrainte.
      </Text>
      <View style={styles.grid}>
        {DAYS.map((d, i) => (
          <View key={d} style={styles.cell}>
            <Field
              label={d}
              value={week[i] ?? ''}
              onChangeText={(t) => {
                const w = week.map((x, k) => (k === i ? t : x))
                setWeek(w)
                emit(w, exceptions)
              }}
              placeholder="9h-12h"
            />
          </View>
        ))}
      </View>
      <Field
        label="Exceptions, une ligne par date (AAAA-MM-JJ : créneaux ou « indisponible »)"
        value={exceptions}
        onChangeText={(t) => {
          setExceptions(t)
          emit(week, t)
        }}
        multiline
        placeholder={'2027-02-06 : 14h-18h\n2027-02-07 : indisponible'}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: 8 },
  h: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.encre },
  meta: { fontFamily: fonts.monoMedium, fontSize: 12, color: colors.grisTexte },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { minWidth: 150, flexGrow: 1, flexBasis: 150 },
})
