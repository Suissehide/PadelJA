import {
  CalendarDays,
  Check,
  colors,
  Field,
  FieldLabel,
  fonts,
  Icon,
  rules,
  useTheme,
  X,
} from '@padelja/design-system'
import type { AvailabilitySlots, MessageKey } from '@padelja/shared'
import { createElement, useState } from 'react'
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { type T, useT } from '@/lib/i18n'

type Slot = { from: string; to: string }
type Exception = { date: string; slots: Slot[] }

/** « Lun », « Mon », « Lun » : jour court, 0 = lundi (le 1er janvier 2024 est un lundi). */
const dayName = (t: T, i: number) => {
  const s = t.date(new Date(Date.UTC(2024, 0, 1 + i, 12)), { weekday: 'short' }).replace('.', '')
  return s.charAt(0).toUpperCase() + s.slice(1)
}
const WEEK = [0, 1, 2, 3, 4, 5, 6]
/** Trois moments par jour : une case cochée devient un créneau. */
const MOMENTS = [
  { key: 'matin', label: 'avail.morning', hours: [8, 12], slot: { from: '08:00', to: '12:00' } },
  { key: 'aprem', label: 'avail.afternoon', hours: [12, 18], slot: { from: '12:00', to: '18:00' } },
  { key: 'soir', label: 'avail.evening', hours: [18, 23], slot: { from: '18:00', to: '23:00' } },
] as const
type MomentKey = (typeof MOMENTS)[number]['key']

const minutes = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return (h ?? 0) * 60 + (m ?? 0)
}
/** Moments couverts par des créneaux (un créneau précis « 19h-21h » coche « Soir »). */
const momentsOf = (slots: Slot[]): Set<MomentKey> =>
  new Set(
    MOMENTS.filter((m) =>
      slots.some(
        (s) => minutes(s.from) < minutes(m.slot.to) && minutes(s.to) > minutes(m.slot.from),
      ),
    ).map((m) => m.key),
  )
const slotsOf = (on: Set<MomentKey>): Slot[] =>
  MOMENTS.filter((m) => on.has(m.key)).map((m) => ({ ...m.slot }))

const ALL = new Set<MomentKey>(['matin', 'aprem', 'soir'])
const PRESETS: { label: MessageKey; week: (MomentKey[] | 'all')[] | null }[] = [
  { label: 'avail.always', week: null },
  {
    label: 'avail.eveningsWeekend',
    week: [['soir'], ['soir'], ['soir'], ['soir'], ['soir'], 'all', 'all'],
  },
  { label: 'avail.weekend', week: [[], [], [], [], [], 'all', 'all'] },
]

/** « Lun–Ven : soir · Sam–Dim : toute la journée ». */
function summary(t: T, week: Set<MomentKey>[]) {
  if (!week.some((d) => d.size)) return t('avail.none')
  const label = (s: Set<MomentKey>) =>
    s.size === 3
      ? t('avail.allDay')
      : s.size === 0
        ? t('avail.off')
        : MOMENTS.filter((m) => s.has(m.key))
            .map((m) => t(m.label).toLowerCase())
            .join(` ${t('avail.and')} `)
  const parts: string[] = []
  let i = 0
  while (i < 7) {
    const text = label(week[i] ?? new Set())
    let j = i
    while (j + 1 < 7 && label(week[j + 1] ?? new Set()) === text) j++
    parts.push(`${dayName(t, i)}${j > i ? `–${dayName(t, j)}` : ''} : ${text}`)
    i = j + 1
  }
  return parts.join(' · ')
}

/** « 2027-02-06 » → « Sam. 6 février ». */
function dayLabel(t: T, date: string) {
  const d = new Date(`${date}T12:00:00`)
  if (Number.isNaN(d.getTime())) return date
  const s = t.date(d, { weekday: 'short', day: 'numeric', month: 'long' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}
/** « 27/03/2027 » ou « 2027-03-27 » → « 2027-03-27 ». */
function isoDate(text: string) {
  const t = text.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t
  const m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/)
  return m ? `${m[3]}-${m[2]?.padStart(2, '0')}-${m[1]?.padStart(2, '0')}` : null
}
const EXCEPTION_CHOICES: { key: 'off' | MomentKey; label: MessageKey }[] = [
  { key: 'off', label: 'avail.unavailable' },
  ...MOMENTS.map((m) => ({ key: m.key, label: m.label })),
]

/**
 * Disponibilités (PJA-118), maquette Web · Joueur JP1 : trois moments par jour à cocher d'un
 * toucher, raccourcis, phrase qui résume, exceptions datées. Rien de coché : aucune contrainte ;
 * dès qu'un jour a un moment coché, un jour vide est indisponible. Le planning en tient compte.
 */
export function AvailabilityEditor({
  value,
  onChange,
}: {
  value: AvailabilitySlots
  onChange: (v: AvailabilitySlots) => void
}) {
  const t = useT()
  const c = useTheme()
  const [week, setWeek] = useState<Set<MomentKey>[]>(() =>
    Array.from({ length: 7 }, (_, i) => momentsOf(value?.week[i] ?? [])),
  )
  const [exceptions, setExceptions] = useState<Exception[]>(() => value?.exceptions ?? [])
  const [date, setDate] = useState('')
  const [choice, setChoice] = useState<'off' | MomentKey>('off')
  const [error, setError] = useState<string | null>(null)
  // Champ date du web non contrôlé : le remettre à zéro en changeant sa clé (un `value` vidé
  // à chaque frappe incomplète effacerait le jour et le mois déjà tapés).
  const [dateKey, setDateKey] = useState(0)

  const emit = (w: Set<MomentKey>[], ex: Exception[]) => {
    setWeek(w)
    setExceptions(ex)
    const slots = w.map(slotsOf)
    onChange(slots.some((d) => d.length) || ex.length ? { week: slots, exceptions: ex } : null)
  }
  const toggle = (day: number, m: MomentKey) =>
    emit(
      week.map((s, i) => {
        if (i !== day) return s
        const next = new Set(s)
        if (next.has(m)) next.delete(m)
        else next.add(m)
        return next
      }),
      exceptions,
    )
  const preset = (p: (typeof PRESETS)[number]) =>
    emit(
      Array.from(
        { length: 7 },
        (_, i) => new Set(p.week ? (p.week[i] === 'all' ? ALL : (p.week[i] as MomentKey[])) : []),
      ),
      exceptions,
    )
  const same = (p: (typeof PRESETS)[number]) =>
    week.every((s, i) => {
      const want = p.week
        ? p.week[i] === 'all'
          ? ALL
          : new Set(p.week[i] as MomentKey[])
        : new Set()
      return s.size === want.size && [...s].every((x) => want.has(x))
    })
  const addException = () => {
    const d = isoDate(date)
    if (!d || Number.isNaN(Date.parse(d))) return setError(t('avail.badDate'))
    const slots = choice === 'off' ? [] : slotsOf(new Set([choice]))
    emit(
      week,
      [...exceptions.filter((x) => x.date !== d), { date: d, slots }].sort((a, b) =>
        a.date.localeCompare(b.date),
      ),
    )
    setDate('')
    setDateKey((k) => k + 1)
    setError(null)
  }

  return (
    <View style={styles.box}>
      <View style={styles.presets}>
        {PRESETS.map((p) => {
          const on = same(p)
          return (
            <Pressable
              key={p.label}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => preset(p)}
              style={[styles.preset, { borderColor: c.encre }, on && { backgroundColor: c.encre }]}
            >
              <Text style={[styles.presetText, { color: on ? c.papier : c.encre }]}>
                {t(p.label)}
              </Text>
            </Pressable>
          )
        })}
      </View>

      <View style={styles.grid}>
        <View style={styles.row}>
          <View style={styles.dayCol} />
          {MOMENTS.map((m) => (
            <View key={m.key} style={styles.cell}>
              <Text style={[styles.moment, { color: c.encre }]}>{t(m.label)}</Text>
              <Text style={[styles.hours, { color: c.grisTexte }]}>
                {m.hours.map((h) => (t.locale === 'fr' ? `${h}h` : `${h}:00`)).join('–')}
              </Text>
            </View>
          ))}
        </View>
        {WEEK.map((i) => (
          <View key={i} style={styles.row}>
            <Text style={[styles.dayCol, styles.day, { color: c.encre }]}>{dayName(t, i)}</Text>
            {MOMENTS.map((m) => {
              const on = week[i]?.has(m.key) ?? false
              return (
                <Pressable
                  key={m.key}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${dayName(t, i)} ${t(m.label)}`}
                  onPress={() => toggle(i, m.key)}
                  style={(state) => {
                    const { hovered } = state as typeof state & { hovered?: boolean }
                    return [
                      styles.cell,
                      styles.box3,
                      { borderColor: on ? c.encre : '#BBBBBB', backgroundColor: c.blanc },
                      on && { backgroundColor: c.piste },
                      !on && hovered && { backgroundColor: c.papier },
                    ]
                  }}
                >
                  {on ? (
                    <View style={styles.on}>
                      <Icon icon={Check} size={14} color={colors.blanc} strokeWidth={3} />
                      <Text style={styles.onText}>{t('avail.available')}</Text>
                    </View>
                  ) : (
                    <Text style={[styles.off, { color: c.grisClair }]}>—</Text>
                  )}
                </Pressable>
              )
            })}
          </View>
        ))}
      </View>

      <View style={[styles.summary, { borderColor: c.encre, backgroundColor: c.blanc }]}>
        <Icon icon={CalendarDays} size={16} />
        <Text style={[styles.summaryText, { color: c.encre }]}>{summary(t, week)}</Text>
      </View>

      <FieldLabel>{t('avail.exceptions')}</FieldLabel>
      {exceptions.map((e, k) => (
        <View
          key={e.date}
          style={[styles.exception, { borderColor: c.encre, backgroundColor: c.blanc }]}
        >
          <Text style={[styles.exDate, { color: c.encre }]}>{dayLabel(t, e.date)}</Text>
          <Text style={[styles.exSlots, { color: e.slots.length ? '#00599C' : c.alerte }]}>
            {e.slots.length
              ? t('avail.only', {
                  moments: MOMENTS.filter((m) => momentsOf(e.slots).has(m.key))
                    .map((m) => t(m.label))
                    .join(', '),
                })
              : t('avail.offAllDay')}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('avail.removeException', { date: dayLabel(t, e.date) })}
            onPress={() =>
              emit(
                week,
                exceptions.filter((_, n) => n !== k),
              )
            }
            hitSlop={8}
          >
            <Icon icon={X} size={15} color={c.grisTexte} />
          </Pressable>
        </View>
      ))}
      <View style={[styles.add, { borderColor: c.encre }]}>
        <View style={styles.addDate}>
          {Platform.OS === 'web' ? (
            <View style={styles.webDate}>
              <FieldLabel>{t('avail.date').toUpperCase()}</FieldLabel>
              {createElement('input', {
                key: dateKey,
                type: 'date',
                onChange: (ev: { target: { value: string } }) => {
                  setDate(ev.target.value)
                  setError(null)
                },
                'aria-label': t('avail.exceptionDate'),
                style: {
                  height: 44,
                  boxSizing: 'border-box',
                  border: `1.5px solid ${c.encre}`,
                  background: c.blanc,
                  padding: '0 10px',
                  fontFamily: fonts.monoMedium,
                  fontSize: 15,
                  color: c.encre,
                },
              })}
              {error ? <Text style={[styles.error, { color: c.alerte }]}>{error}</Text> : null}
            </View>
          ) : (
            <Field
              label={t('avail.date')}
              value={date}
              onChangeText={setDate}
              placeholder={t('avail.datePlaceholder')}
              keyboardType="numbers-and-punctuation"
              error={error}
            />
          )}
        </View>
        <View style={styles.addChoice}>
          <FieldLabel>{t('avail.thatDay')}</FieldLabel>
          <View style={styles.choices}>
            {EXCEPTION_CHOICES.map((x) => {
              const on = choice === x.key
              return (
                <Pressable
                  key={x.key}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => setChoice(x.key)}
                  style={[
                    styles.choice,
                    { borderColor: c.encre },
                    on && { backgroundColor: c.encre },
                  ]}
                >
                  <Text style={[styles.choiceText, { color: on ? c.papier : c.encre }]}>
                    {t(x.label)}
                  </Text>
                </Pressable>
              )
            })}
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={addException}
          disabled={!date}
          style={[styles.addBtn, { backgroundColor: c.encre }, !date && { opacity: 0.4 }]}
        >
          <Text style={[styles.addBtnText, { color: c.papier }]}>
            {t('common.add').toUpperCase()}
          </Text>
        </Pressable>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: 12 },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  preset: { height: 36, paddingHorizontal: 12, justifyContent: 'center', borderWidth: rules.ligne },
  presetText: { fontFamily: fonts.monoBold, fontSize: 12 },
  grid: { gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dayCol: { width: 52 },
  day: { fontFamily: fonts.display, fontSize: 18, textTransform: 'uppercase' },
  cell: { flex: 1, minWidth: 0 },
  moment: { fontFamily: fonts.display, fontSize: 16 },
  hours: { fontFamily: fonts.monoBold, fontSize: 10, marginTop: 2, marginBottom: 4 },
  box3: { height: 42, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  on: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  onText: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.blanc },
  off: { fontFamily: fonts.monoBold, fontSize: 12 },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: rules.ligne,
    borderLeftWidth: 5,
  },
  summaryText: { flex: 1, fontFamily: fonts.monoBold, fontSize: 13, lineHeight: 18 },
  exception: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: rules.ligne,
  },
  exDate: { width: 150, fontFamily: fonts.monoBold, fontSize: 13 },
  exSlots: { flex: 1, fontFamily: fonts.monoBold, fontSize: 12 },
  add: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: 10,
    padding: 12,
    borderWidth: rules.ligne,
    borderStyle: 'dashed',
  },
  addDate: { width: 180 },
  webDate: { gap: 6 },
  error: { fontFamily: fonts.monoBold, fontSize: 12 },
  addChoice: { gap: 6, flexGrow: 1 },
  choices: { flexDirection: 'row', flexWrap: 'wrap' },
  choice: {
    height: 44,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderWidth: rules.ligne,
    marginRight: -1.5,
  },
  choiceText: { fontFamily: fonts.display, fontSize: 15, textTransform: 'uppercase' },
  addBtn: { height: 44, paddingHorizontal: 16, justifyContent: 'center' },
  addBtnText: { fontFamily: fonts.display, fontSize: 16 },
})
