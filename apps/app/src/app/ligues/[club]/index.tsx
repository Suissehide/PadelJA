import { Button, colors, Field, fonts, rules } from '@padelja/design-system'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { api, errorMessage } from '@/lib/api'

/** Ligues du club (PJA-75) : liste et création (une ligne par équipe : « Léa / Max ; lea@mail.fr »). */
export default function LeaguesScreen() {
  const { club } = useLocalSearchParams<{ club: string }>()
  const [list, setList] = useState<{ id: string; name: string; level: string; startsOn: string }[]>(
    [],
  )
  const [name, setName] = useState('Ligue du jeudi')
  const [level, setLevel] = useState('')
  const [startsOn, setStartsOn] = useState(new Date().toISOString().slice(0, 10))
  const [weeks, setWeeks] = useState('6')
  const [teams, setTeams] = useState('')
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    api
      .GET('/clubs/{clubId}/leagues', { params: { path: { clubId: club } } })
      .then((res) => (res.data ? setList(res.data) : setError(errorMessage(res.error))))
  }, [club])
  useEffect(load, [load])

  const lines = teams
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [n, e] = l.split(';').map((x) => x.trim())
      return { name: n ?? '', email: e || null }
    })

  async function create() {
    const res = await api.POST('/clubs/{clubId}/leagues', {
      params: { path: { clubId: club } },
      body: { name, level, startsOn, weeks: Number(weeks) || 1, teams: lines },
    })
    if (res.data)
      router.push({ pathname: '/ligues/[club]/[id]', params: { club, id: res.data.id } })
    else setError(errorMessage(res.error))
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.kicker}>UNE JOURNÉE PAR SEMAINE · SANS MOJA</Text>
          <Text style={styles.title}>Ligues</Text>
        </View>
        {list.map((l) => (
          <Text
            key={l.id}
            style={styles.row}
            onPress={() =>
              router.push({ pathname: '/ligues/[club]/[id]', params: { club, id: l.id } })
            }
          >
            {l.startsOn} · {l.name} {l.level ? `· ${l.level}` : ''} →
          </Text>
        ))}
        <Text style={styles.h2}>NOUVELLE LIGUE</Text>
        <Field label="Nom" value={name} onChangeText={setName} />
        <View style={styles.inline}>
          <View style={styles.grow}>
            <Field
              label="Niveau"
              value={level}
              onChangeText={setLevel}
              placeholder="P250, débutants…"
            />
          </View>
          <View style={styles.grow}>
            <Field label="1re journée (AAAA-MM-JJ)" value={startsOn} onChangeText={setStartsOn} />
          </View>
          <View style={styles.grow}>
            <Field
              label="Semaines"
              value={weeks}
              keyboardType="number-pad"
              onChangeText={setWeeks}
            />
          </View>
        </View>
        <Field
          label={`Équipes, une par ligne, e-mail facultatif (${lines.length})`}
          value={teams}
          onChangeText={setTeams}
          multiline
          style={styles.area}
          placeholder={'Léa / Max ; lea@mail.fr\nInès / Tom'}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button label="Créer la ligue et son calendrier" onPress={create} />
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
  title: { fontFamily: fonts.display, fontSize: 48, color: colors.encre },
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
  area: { minHeight: 160, textAlignVertical: 'top' },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})
