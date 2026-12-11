import { Button, Choices, colors, Field, fonts, rules } from '@padelja/design-system'
import { ANIMATION_FORMAT_LABELS, ANIMATION_FORMATS, type Animation } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { api, errorMessage } from '@/lib/api'

type Format = Animation['format']
type Item = Pick<Animation, 'id' | 'code' | 'name' | 'date' | 'format' | 'finished'>

/** Animations du club (PJA-74) : soirées americano, mexicano, mix, montante-descendante, hors homologation. */
export default function AnimationsScreen() {
  const { club } = useLocalSearchParams<{ club: string }>()
  const [list, setList] = useState<Item[]>([])
  const [name, setName] = useState('Soirée americano')
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [format, setFormat] = useState<Format>('AMERICANO')
  const [teams, setTeams] = useState<'solo' | 'teams'>('solo')
  const [courts, setCourts] = useState('4')
  const [minutes, setMinutes] = useState('15')
  const [names, setNames] = useState('')
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    api
      .GET('/clubs/{clubId}/animations', { params: { path: { clubId: club } } })
      .then((res) => (res.data ? setList(res.data) : setError(errorMessage(res.error))))
  }, [club])
  useEffect(load, [load])

  const lines = names
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)

  async function create() {
    const res = await api.POST('/clubs/{clubId}/animations', {
      params: { path: { clubId: club } },
      body: {
        name,
        date,
        format,
        teams: teams === 'teams',
        courts: Number(courts) || 1,
        mixRounds: 3,
        roundMinutes: Number(minutes) || 15,
        names: lines,
      },
    })
    if (res.data) router.push({ pathname: '/animation/[id]', params: { id: res.data.id, club } })
    else setError(errorMessage(res.error))
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.kicker}>HORS HOMOLOGATION · SANS MOJA</Text>
          <Text style={styles.title}>Animations</Text>
        </View>
        {list.map((a) => (
          <Text
            key={a.id}
            style={styles.row}
            onPress={() => router.push({ pathname: '/animation/[id]', params: { id: a.id, club } })}
          >
            {a.date} · {a.name} · {ANIMATION_FORMAT_LABELS[a.format]}
            {a.finished ? ' · terminée' : ''} →
          </Text>
        ))}
        <Text style={styles.h2}>NOUVELLE ANIMATION</Text>
        <Field label="Nom" value={name} onChangeText={setName} />
        <Field label="Date (AAAA-MM-JJ)" value={date} onChangeText={setDate} />
        <Choices
          options={ANIMATION_FORMATS.map((f) => ({ value: f, label: ANIMATION_FORMAT_LABELS[f] }))}
          value={format}
          onChange={setFormat}
        />
        <Choices
          options={[
            { value: 'solo', label: 'Individuel (partenaires tournants)' },
            { value: 'teams', label: 'Équipes fixes' },
          ]}
          value={teams}
          onChange={setTeams}
        />
        <View style={styles.inline}>
          <View style={styles.grow}>
            <Field
              label="Pistes"
              value={courts}
              keyboardType="number-pad"
              onChangeText={setCourts}
            />
          </View>
          <View style={styles.grow}>
            <Field
              label="Minutes par round"
              value={minutes}
              keyboardType="number-pad"
              onChangeText={setMinutes}
            />
          </View>
        </View>
        <Field
          label={
            teams === 'teams'
              ? `Équipes, une par ligne (${lines.length})`
              : `Joueurs, un par ligne (${lines.length})`
          }
          value={names}
          onChangeText={setNames}
          multiline
          style={styles.area}
          placeholder={teams === 'teams' ? 'Léa / Max\nInès / Tom' : 'Léa Martin\nMax Durand'}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button label="Créer l’animation" onPress={create} />
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 720, width: '100%', alignSelf: 'center' },
  header: {
    borderBottomWidth: rules.section,
    borderColor: colors.encre,
    paddingBottom: 12,
    gap: 6,
  },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
  title: {
    fontFamily: fonts.display,
    fontSize: 56,
    lineHeight: 58,
    textTransform: 'uppercase',
    color: colors.encre,
  },
  h2: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    letterSpacing: 0.7,
    color: colors.encre,
    marginTop: 12,
  },
  row: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.encre, paddingVertical: 6 },
  inline: { flexDirection: 'row', gap: 8 },
  grow: { flex: 1 },
  area: { minHeight: 160, textAlignVertical: 'top' },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})
