import { Button, colors, Field, fonts, rules } from '@padelja/design-system'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { api, errorMessage } from '@/lib/api'

export const parseScale = (v: string) =>
  v
    .split(/[\s,;]+/)
    .map(Number)
    .filter((n) => Number.isInteger(n) && n >= 0)

/** Circuits multi-clubs du club organisateur (PJA-98) : liste et création. */
export default function CircuitsScreen() {
  const { club } = useLocalSearchParams<{ club: string }>()
  const [list, setList] = useState<{ id: string; name: string; stages: number }[]>([])
  const [name, setName] = useState('Circuit du printemps')
  const [scale, setScale] = useState('100, 70, 50, 50, 30, 30, 30, 30')
  const [participation, setParticipation] = useState('5')
  const [qualifiers, setQualifiers] = useState('8')
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    api
      .GET('/clubs/{clubId}/circuits', { params: { path: { clubId: club } } })
      .then((res) => (res.data ? setList(res.data) : setError(errorMessage(res.error))))
  }, [club])
  useEffect(load, [load])

  async function create() {
    const res = await api.POST('/clubs/{clubId}/circuits', {
      params: { path: { clubId: club } },
      body: {
        name,
        scale: parseScale(scale),
        participation: Number(participation) || 0,
        qualifiers: Number(qualifiers) || 1,
      },
    })
    if (res.data)
      router.push({ pathname: '/circuits/[club]/[id]', params: { club, id: res.data.id } })
    else setError(errorMessage(res.error))
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.kicker}>PLUSIEURS CLUBS · CUMUL DES POINTS</Text>
          <Text style={styles.title}>Circuits</Text>
        </View>
        {list.map((c) => (
          <Text
            key={c.id}
            style={styles.row}
            onPress={() =>
              router.push({ pathname: '/circuits/[club]/[id]', params: { club, id: c.id } })
            }
          >
            {c.name} · {c.stages} étape(s) →
          </Text>
        ))}
        <Text style={styles.h2}>NOUVEAU CIRCUIT</Text>
        <Field label="Nom" value={name} onChangeText={setName} />
        <Field label="Points par place (1re, 2e, 3e…)" value={scale} onChangeText={setScale} />
        <View style={styles.inline}>
          <View style={styles.grow}>
            <Field
              label="Points de participation"
              value={participation}
              keyboardType="number-pad"
              onChangeText={setParticipation}
            />
          </View>
          <View style={styles.grow}>
            <Field
              label="Qualifiés pour le master"
              value={qualifiers}
              keyboardType="number-pad"
              onChangeText={setQualifiers}
            />
          </View>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button label="Créer le circuit" onPress={create} />
      </ScrollView>
    </SafeAreaView>
  )
}

export const styles = StyleSheet.create({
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
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  grow: { flex: 1, minWidth: 140 },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})
