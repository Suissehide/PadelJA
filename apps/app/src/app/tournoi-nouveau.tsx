import {
  Button,
  Checkbox,
  Choices,
  colors,
  Field,
  fonts,
  Header,
  Kicker,
  ListRow,
  Meta,
  SectionTitle,
  Steps,
  Title,
  useToastError,
} from '@padelja/design-system'
import { suggestFormats } from '@padelja/fft-rules'
import type { Court, EventInput, MyClub } from '@padelja/shared'
import { router } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DeskButton, desk } from '@/components/Desk'
import { NeedClub } from '@/components/Onboarding'
import { DeskBody, deskScreen, PageHeader, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { CURRENT_CLUB, storage } from '@/lib/storage'

const STEPS = ['Tournoi', 'Épreuves', 'Pistes et horaires'] as const
const DESK_STEPS = ['Infos et épreuves', 'Pistes et horaires'] as const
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
  // Compte sans aucun club (maquette Web · JA sans données, JV-NT) : bloqué dès l'ouverture
  const [noClub, setNoClub] = useState(false)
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
  const [, setError] = useToastError()
  const [adding, setAdding] = useState(false)

  useEffect(() => {
    ;(async () => {
      const { data } = await api.GET('/clubs')
      if (data && data.length === 0) return setNoClub(true)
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
    if ((step === 1 || desktop) && !events.length) return setError('Ajoute au moins une épreuve')
    if (desktop) return setStep(1)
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

  const infoFields = (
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
          <Field label="Fin" value={endsOn} onChangeText={setEndsOn} placeholder="AAAA-MM-JJ" />
        </View>
      </View>
      <Field label="N° d'homologation" value={homologation} onChangeText={setHomologation} />
    </>
  )
  const eventForm = (
    <>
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
            label="Prix par joueur (€)"
            value={price}
            onChangeText={setPrice}
            keyboardType="decimal-pad"
            placeholder="0"
          />
        </View>
      </View>
    </>
  )
  const courtFields = (
    <>
      {courts.length === 0 ? <Meta>Aucune piste : ajoute-les dans « Mon club ».</Meta> : null}
      {courts.map((c) => (
        <Checkbox
          key={c.id}
          checked={courtIds.includes(c.id)}
          onChange={() => toggleCourt(c.id)}
          label={c.name}
        />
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
  )
  const first = events[0]
  const suggestion = useMemo(() => {
    if (!first) return null
    const [sh, sm] = dayStartsAt.split(':').map(Number)
    const [eh, em] = dayEndsAt.split(':').map(Number)
    const list = suggestFormats({
      teams: Math.min(first.maxTeams, 64),
      courts: courtIds.length || 1,
      windowMin: (eh ?? 20) * 60 + (em ?? 0) - ((sh ?? 9) * 60 + (sm ?? 0)),
      matchFormat: first.matchFormat,
    }).sort(
      (a, b) =>
        Number(b.fits && b.meetsMinimum) - Number(a.fits && a.meetsMinimum) ||
        b.minMatches - a.minMatches ||
        a.durationMin - b.durationMin,
    )
    return { best: list[0], others: list.slice(1, 3) }
  }, [first, courtIds.length, dayStartsAt, dayEndsAt])
  const endAt = (min: number) => {
    const [h, m] = dayStartsAt.split(':').map(Number)
    const t = (h ?? 9) * 60 + (m ?? 0) + min
    return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
  }

  if (desktop) {
    const total = events.reduce((n, e) => n + e.maxTeams, 0)
    return (
      <View style={styles.page}>
        <PageHeader kicker={club?.name ?? ' '} title="Nouveau tournoi">
          <Steps items={DESK_STEPS} active={step} onSelect={(i) => i < step && setStep(i)} />
        </PageHeader>
        {noClub ? <NeedClub desktop /> : null}
        {step === 0 ? (
          <View
            style={[desk.columns, noClub && styles.locked]}
            pointerEvents={noClub ? 'none' : 'auto'}
          >
            <ScrollView
              style={[styles.col, styles.narrow]}
              contentContainerStyle={styles.colContent}
            >
              <Text style={desk.h2}>Infos</Text>
              {infoFields}
            </ScrollView>
            <ScrollView style={[styles.col, styles.wide]} contentContainerStyle={styles.colContent}>
              <View style={styles.head}>
                <Text style={desk.h2}>Épreuves</Text>
                <Text style={desk.label}>
                  {events.length} épreuve{events.length > 1 ? 's' : ''} · {total} paires max
                </Text>
              </View>
              {events.map((e) => (
                <View key={e.key} style={styles.eventRow}>
                  <Text style={styles.eventBig} numberOfLines={1}>
                    {e.category} {GENDER_LABEL[e.gender]}
                  </Text>
                  <View style={styles.grow}>
                    <Text style={desk.pair}>
                      {GENDERS.find((g) => g.value === e.gender)?.label} · {e.category}
                    </Text>
                    <Text style={desk.body}>
                      {e.maxTeams} paires max · format {e.matchFormat}
                      {e.priceCents ? ` · ${e.priceCents / 100} € / joueur` : ''}
                    </Text>
                  </View>
                  <Text
                    style={[desk.label, styles.link]}
                    onPress={() => setEvents(events.filter((x) => x.key !== e.key))}
                  >
                    Retirer
                  </Text>
                </View>
              ))}
              {adding ? (
                <View style={styles.form}>
                  {eventForm}
                  <DeskButton
                    label="Ajouter l’épreuve"
                    onPress={() => {
                      addEvent()
                      setAdding(false)
                    }}
                  />
                </View>
              ) : (
                <DeskButton
                  label="+ Ajouter une épreuve"
                  tone="contour"
                  onPress={() => setAdding(true)}
                />
              )}
            </ScrollView>
            <View style={desk.side}>
              <Text style={desk.h2}>Format suggéré</Text>
              {first && suggestion?.best ? (
                <>
                  <View style={styles.suggest}>
                    <Text style={styles.suggestKicker}>
                      {first.category} {GENDER_LABEL[first.gender]} · {first.maxTeams} paires ·{' '}
                      {courtIds.length} piste{courtIds.length > 1 ? 's' : ''} · {dayStartsAt}–
                      {dayEndsAt}
                    </Text>
                    <Text style={styles.suggestTitle}>{suggestion.best.label}</Text>
                    <Text style={styles.suggestKicker}>
                      {suggestion.best.matches} matchs, {suggestion.best.minMatches} garantis par
                      paire,{' '}
                      {suggestion.best.fits
                        ? `fin estimée ${endAt(suggestion.best.durationMin)}.`
                        : 'dépasse l’horaire : ajoutez des pistes ou allongez la journée.'}
                    </Text>
                  </View>
                  {suggestion.others.length ? (
                    <Text style={desk.body}>
                      Autres formats possibles :{' '}
                      {suggestion.others
                        .map(
                          (f) =>
                            `${f.label.toLowerCase()} (${f.fits ? `fin ${endAt(f.durationMin)}` : 'dépasse l’horaire'})`,
                        )
                        .join(', ')}
                      . Le format se choisit ensuite par épreuve.
                    </Text>
                  ) : null}
                </>
              ) : (
                <Text style={desk.body}>Ajoutez une épreuve pour voir le format conseillé.</Text>
              )}
              <View style={styles.grow} />
              <DeskButton label="Continuer : pistes et horaires →" onPress={next} />
              <Text style={[desk.label, styles.link, styles.center]} onPress={() => router.back()}>
                Annuler
              </Text>
            </View>
          </View>
        ) : (
          <View style={desk.columns}>
            <ScrollView style={[styles.col, styles.wide]} contentContainerStyle={styles.colContent}>
              <Text style={desk.h2}>Pistes et horaires</Text>
              {courtFields}
            </ScrollView>
            <View style={desk.side}>
              <Text style={desk.h2}>Récapitulatif</Text>
              <Text style={desk.pair}>{name}</Text>
              <Text style={desk.body}>
                {startsOn === endsOn ? startsOn : `${startsOn} → ${endsOn}`} · {events.length}{' '}
                épreuve{events.length > 1 ? 's' : ''} · {courtIds.length} piste
                {courtIds.length > 1 ? 's' : ''}
              </Text>
              <View style={styles.grow} />
              <DeskButton label="Créer le tournoi →" onPress={create} />
              <Text style={[desk.label, styles.link, styles.center]} onPress={() => setStep(0)}>
                Étape précédente
              </Text>
            </View>
          </View>
        )}
      </View>
    )
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <Header style={desktop && deskScreen.header}>
          <Kicker style={desktop && deskScreen.kicker}>{club?.name.toUpperCase() ?? ' '}</Kicker>
          <Title style={desktop && deskScreen.title}>NOUVEAU TOURNOI</Title>
        </Header>
        <DeskBody desktop={desktop}>
          {noClub ? <NeedClub desktop={false} /> : null}
          <View
            style={[styles.mobileForm, noClub && styles.locked]}
            pointerEvents={noClub ? 'none' : 'auto'}
          >
            <Steps items={STEPS} active={step} onSelect={(i) => i < step && setStep(i)} />

            {step === 0 ? infoFields : null}

            {step === 1 ? (
              <>
                <SectionTitle>
                  {events.length} ÉPREUVE{events.length > 1 ? 'S' : ''} ·{' '}
                  {events.reduce((n, e) => n + e.maxTeams, 0)} PAIRES MAX
                </SectionTitle>
                {events.map((e) => (
                  <ListRow key={e.key}>
                    <Text style={styles.eventCode}>
                      {e.category} {GENDER_LABEL[e.gender]}
                    </Text>
                    <Meta style={styles.grow}>
                      Format {e.matchFormat} · {e.maxTeams} paires
                      {e.priceCents ? ` · ${e.priceCents / 100} €` : ''}
                    </Meta>
                    <Button
                      label="Retirer"
                      variant="discret"
                      onPress={() => setEvents(events.filter((x) => x.key !== e.key))}
                    />
                  </ListRow>
                ))}
                <SectionTitle>AJOUTER UNE ÉPREUVE</SectionTitle>
                {eventForm}
                <Button label="+ Ajouter l'épreuve" variant="contour" onPress={addEvent} />
              </>
            ) : null}

            {step === 2 ? (
              <>
                <SectionTitle>PISTES UTILISÉES</SectionTitle>
                {courtFields}
              </>
            ) : null}

            {step < 2 ? (
              <Button
                label={`Continuer : ${STEPS[step + 1]?.toLowerCase()}`}
                arrow
                onPress={next}
              />
            ) : (
              <Button label="Créer le tournoi" arrow onPress={create} disabled={!club} />
            )}
            <Button
              label={step ? 'Étape précédente' : 'Annuler'}
              variant="discret"
              onPress={() => (step ? setStep(step - 1) : router.back())}
            />
          </View>
        </DeskBody>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  locked: { opacity: 0.35 },
  mobileForm: { gap: 12 },
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 620, width: '100%' },
  eventCode: { fontFamily: fonts.display, fontSize: 28, color: colors.piste, minWidth: 96 },
  inline: { flexDirection: 'row', gap: 12 },
  grow: { flex: 1 },
  col: { flex: 1, borderRightWidth: 1.5, borderColor: colors.encre },
  wide: { flex: 1 },
  narrow: { flexGrow: 0, flexShrink: 0, flexBasis: 350 },
  colContent: { padding: 32, gap: 14 },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  eventRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    paddingVertical: 18,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  eventBig: { fontFamily: fonts.display, fontSize: 40, color: colors.piste, width: 130 },
  link: { textDecorationLine: 'underline' },
  center: { textAlign: 'center' },
  form: { gap: 12, padding: 16, borderWidth: 1.5, borderColor: colors.encre },
  suggest: { backgroundColor: colors.piste, padding: 20, gap: 10 },
  suggestKicker: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.blanc },
  suggestTitle: {
    fontFamily: fonts.display,
    fontSize: 40,
    lineHeight: 42,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
})
