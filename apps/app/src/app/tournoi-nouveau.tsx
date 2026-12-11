import { Button, Choices, colors, Field, fonts, rules } from '@padelja/design-system'
import type { Court, EventInput, MyClub } from '@padelja/shared'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DeskBody, deskScreen, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { CURRENT_CLUB, storage } from '@/lib/storage'

const STEPS = ['Tournoi', 'Épreuves', 'Pistes et horaires'] as const
const CATEGORIES = ['P25', 'P50', 'P100', 'P250', 'P500', 'P1000'] as const
const GENDERS = [
  { value: 'MEN', label: 'Messieurs' },
  { value: 'WOMEN', label: 'Dames' },
  { value: 'MIXED', label: 'Mixte' },
] as const
const FORMATS = ['A2', 'B2', 'C2', 'D2', 'E', 'F'] as const
const GENDER_LABEL = { MEN: 'M', WOMEN: 'D', MIXED: 'X' } as const

const nextSaturday = () => {
  const d = new Date()
  d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7 || 7))
  return d.toISOString().slice(0, 10)
}

/** Assistant de création en 3 écrans (maquette Web 09) : tournoi, épreuves, pistes et horaires. */
export default function NewTournament() {
  const desktop = useDesktop()
  const [step, setStep] = useState(0)
  const [club, setClub] = useState<MyClub | null>(null)
  const [courts, setCourts] = useState<Court[]>([])
  const [name, setName] = useState('')
  const [startsOn, setStartsOn] = useState(nextSaturday())
  const [endsOn, setEndsOn] = useState(nextSaturday())
  const [homologation, setHomologation] = useState('')
  const [events, setEvents] = useState<(EventInput & { key: number })[]>([
    {
      key: 0,
      category: 'P100',
      gender: 'MEN',
      ageGroup: 'SENIOR',
      matchFormat: 'B2',
      maxTeams: 16,
      blockedSpots: 0,
      priceCents: 0,
    },
  ])
  const [draft, setDraft] = useState<EventInput>({
    category: 'P100',
    gender: 'WOMEN',
    ageGroup: 'SENIOR',
    matchFormat: 'B2',
    maxTeams: 12,
    blockedSpots: 0,
    priceCents: 0,
  })
  const [maxTeams, setMaxTeams] = useState('12')
  const [price, setPrice] = useState('')
  const [courtIds, setCourtIds] = useState<string[]>([])
  const [dayStartsAt, setDayStartsAt] = useState('09:00')
  const [dayEndsAt, setDayEndsAt] = useState('20:00')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    ;(async () => {
      const { data } = await api.GET('/clubs')
      const saved = await storage.get(CURRENT_CLUB)
      const mine = (data ?? []).filter((c) => c.roles.some((r) => r !== 'ASSISTANT'))
      const chosen = mine.find((c) => c.id === saved) ?? mine[0] ?? null
      setClub(chosen)
      if (!chosen) return setError('Il faut être admin ou JAP d’un club pour créer un tournoi')
      const list =
        (await api.GET('/clubs/{clubId}/courts', { params: { path: { clubId: chosen.id } } }))
          .data ?? []
      const active = list.filter((c) => c.active)
      setCourts(active)
      setCourtIds(active.map((c) => c.id))
    })()
  }, [])

  function addEvent() {
    const teams = Number(maxTeams)
    if (!Number.isInteger(teams) || teams < 4) return setError('Au moins 4 paires par épreuve')
    setEvents([
      ...events,
      {
        ...draft,
        key: Date.now(),
        maxTeams: teams,
        priceCents: Math.round(Number(price || 0) * 100),
      },
    ])
    setError(null)
  }

  function next() {
    setError(null)
    if (step === 0 && !name.trim()) return setError('Donne un nom au tournoi')
    if (step === 0 && endsOn < startsOn) return setError('La fin précède le début')
    if (step === 1 && !events.length) return setError('Ajoute au moins une épreuve')
    setStep(step + 1)
  }

  async function create() {
    if (!club) return
    const { data, error: failure } = await api.POST('/clubs/{clubId}/tournaments', {
      params: { path: { clubId: club.id } },
      body: {
        name,
        startsOn,
        endsOn,
        homologationNumber: homologation.trim() || null,
        courtIds,
        dayStartsAt,
        dayEndsAt,
        events: events.map(({ key: _, ...e }) => e),
      },
    })
    if (!data) return setError(errorMessage(failure))
    router.replace({ pathname: '/tournoi/[id]', params: { id: data.id } })
  }

  const toggleCourt = (id: string) =>
    setCourtIds(courtIds.includes(id) ? courtIds.filter((c) => c !== id) : [...courtIds, id])

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <View style={[styles.header, desktop && deskScreen.header]}>
          <Text style={[styles.kicker, desktop && deskScreen.kicker]}>
            {club?.name.toUpperCase() ?? ' '}
          </Text>
          <Text style={[styles.title, desktop && deskScreen.title]}>NOUVEAU TOURNOI</Text>
        </View>
        <DeskBody desktop={desktop}>
          <View style={styles.steps}>
            {STEPS.map((label, i) => (
              <Text key={label} style={[styles.step, i === step && styles.stepOn]}>
                {String(i + 1).padStart(2, '0')} {label.toUpperCase()}
              </Text>
            ))}
          </View>

          {step === 0 ? (
            <>
              <Field
                label="Nom du tournoi"
                value={name}
                onChangeText={setName}
                placeholder="Open d'automne"
              />
              <View style={styles.inline}>
                <View style={styles.grow}>
                  <Field
                    label="Début"
                    value={startsOn}
                    onChangeText={setStartsOn}
                    placeholder="AAAA-MM-JJ"
                  />
                </View>
                <View style={styles.grow}>
                  <Field
                    label="Fin"
                    value={endsOn}
                    onChangeText={setEndsOn}
                    placeholder="AAAA-MM-JJ"
                  />
                </View>
              </View>
              <Field
                label="N° d'homologation"
                value={homologation}
                onChangeText={setHomologation}
              />
            </>
          ) : null}

          {step === 1 ? (
            <>
              <Text style={styles.section}>
                {events.length} ÉPREUVE{events.length > 1 ? 'S' : ''} ·{' '}
                {events.reduce((n, e) => n + e.maxTeams, 0)} PAIRES MAX
              </Text>
              {events.map((e) => (
                <View key={e.key} style={styles.row}>
                  <Text style={styles.eventCode}>
                    {e.category} {GENDER_LABEL[e.gender]}
                  </Text>
                  <Text style={[styles.meta, styles.grow]}>
                    Format {e.matchFormat} · {e.maxTeams} paires
                    {e.priceCents ? ` · ${e.priceCents / 100} €` : ''}
                  </Text>
                  <Button
                    label="Retirer"
                    variant="discret"
                    onPress={() => setEvents(events.filter((x) => x.key !== e.key))}
                  />
                </View>
              ))}
              <Text style={styles.section}>AJOUTER UNE ÉPREUVE</Text>
              <Choices
                options={CATEGORIES.map((c) => ({ value: c, label: c }))}
                value={draft.category as (typeof CATEGORIES)[number]}
                onChange={(category) => setDraft({ ...draft, category })}
              />
              <Choices
                options={GENDERS}
                value={draft.gender}
                onChange={(gender) => setDraft({ ...draft, gender })}
              />
              <Choices
                options={FORMATS.map((f) => ({ value: f, label: f }))}
                value={draft.matchFormat as (typeof FORMATS)[number]}
                onChange={(matchFormat) => setDraft({ ...draft, matchFormat })}
              />
              <View style={styles.inline}>
                <View style={styles.grow}>
                  <Field
                    label="Paires max"
                    value={maxTeams}
                    onChangeText={setMaxTeams}
                    keyboardType="number-pad"
                  />
                </View>
                <View style={styles.grow}>
                  <Field
                    label="Prix par paire (€)"
                    value={price}
                    onChangeText={setPrice}
                    keyboardType="decimal-pad"
                    placeholder="0"
                  />
                </View>
              </View>
              <Button label="+ Ajouter l'épreuve" variant="contour" onPress={addEvent} />
            </>
          ) : null}

          {step === 2 ? (
            <>
              <Text style={styles.section}>PISTES UTILISÉES</Text>
              {courts.length === 0 ? (
                <Text style={styles.meta}>Aucune piste : ajoute-les dans « Mon club ».</Text>
              ) : null}
              {courts.map((c) => (
                <Pressable
                  key={c.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: courtIds.includes(c.id) }}
                  onPress={() => toggleCourt(c.id)}
                  style={styles.row}
                >
                  <View style={[styles.box, courtIds.includes(c.id) && styles.boxOn]} />
                  <Text style={styles.rowTitle}>{c.name}</Text>
                </Pressable>
              ))}
              <View style={styles.inline}>
                <View style={styles.grow}>
                  <Field
                    label="Premier match"
                    value={dayStartsAt}
                    onChangeText={setDayStartsAt}
                    placeholder="09:00"
                  />
                </View>
                <View style={styles.grow}>
                  <Field
                    label="Fin de journée"
                    value={dayEndsAt}
                    onChangeText={setDayEndsAt}
                    placeholder="20:00"
                  />
                </View>
              </View>
            </>
          ) : null}

          {error ? <Text style={styles.error}>{error}</Text> : null}
          {step < 2 ? (
            <Button label={`Continuer : ${STEPS[step + 1]?.toLowerCase()}`} arrow onPress={next} />
          ) : (
            <Button label="Créer le tournoi" arrow onPress={create} disabled={!club} />
          )}
          <Button
            label={step ? 'Étape précédente' : 'Annuler'}
            variant="discret"
            onPress={() => (step ? setStep(step - 1) : router.back())}
          />
        </DeskBody>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 620, width: '100%' },
  header: { borderBottomWidth: rules.section, borderColor: colors.encre, paddingBottom: 12 },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
  title: {
    fontFamily: fonts.display,
    fontSize: 56,
    lineHeight: 58,
    textTransform: 'uppercase',
    color: colors.encre,
  },
  steps: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  step: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisClair },
  stepOn: { color: colors.encre, textDecorationLine: 'underline' },
  section: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    letterSpacing: 0.7,
    color: colors.grisTexte,
    marginTop: 8,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
    paddingBottom: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
    paddingVertical: 10,
  },
  eventCode: { fontFamily: fonts.display, fontSize: 28, color: colors.piste, minWidth: 96 },
  rowTitle: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  box: { width: 24, height: 24, borderWidth: 2, borderColor: colors.encre },
  boxOn: { backgroundColor: colors.encre },
  inline: { flexDirection: 'row', gap: 12 },
  grow: { flex: 1 },
  meta: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.grisTexte },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})
