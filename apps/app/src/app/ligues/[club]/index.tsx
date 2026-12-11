import { Button, Choices, colors, Field, fonts, rules } from '@padelja/design-system'
import { LEAGUE_SCORING_LABELS, LEAGUE_SCORINGS } from '@padelja/shared'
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
  const [rounds, setRounds] = useState<'0' | '1' | '2'>('2')
  const [breaks, setBreaks] = useState('')
  const [scoring, setScoring] = useState<(typeof LEAGUE_SCORINGS)[number]>('CLASSIC')
  const [endKind, setEndKind] = useState<'MANUAL' | 'POINTS' | 'MATCHES'>('MANUAL')
  const [endValue, setEndValue] = useState('')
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
      body: {
        name,
        level,
        startsOn,
        weeks: Number(weeks) || 1,
        teams: lines,
        ...(rounds !== '0' && { rounds: Number(rounds) as 1 | 2 }),
        breaks: breaks.match(/\d{4}-\d{2}-\d{2}/g) ?? [],
        scoring,
        endRule:
          endKind === 'MANUAL'
            ? { kind: 'MANUAL' }
            : { kind: endKind, value: Number(endValue) || 1 },
      },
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
          {rounds === '0' ? (
            <View style={styles.grow}>
              <Field
                label="Semaines"
                value={weeks}
                keyboardType="number-pad"
                onChangeText={setWeeks}
              />
            </View>
          ) : null}
        </View>
        <Text style={styles.meta}>CALENDRIER</Text>
        <Choices
          options={[
            { value: '1', label: 'Aller simple' },
            { value: '2', label: 'Aller-retour' },
            { value: '0', label: 'Nombre de semaines' },
          ]}
          value={rounds}
          onChange={setRounds}
        />
        <Field
          label="Trêves : dates de journée sautées (AAAA-MM-JJ, séparées par des espaces)"
          value={breaks}
          onChangeText={setBreaks}
          placeholder="2027-02-18 2027-02-25"
        />
        <Text style={styles.meta}>BARÈME</Text>
        <Choices
          options={LEAGUE_SCORINGS.map((k) => ({ value: k, label: LEAGUE_SCORING_LABELS[k] }))}
          value={scoring}
          onChange={setScoring}
        />
        <Text style={styles.meta}>FIN DE SAISON</Text>
        <View style={styles.inline}>
          <Choices
            options={[
              { value: 'MANUAL', label: 'Manuelle' },
              { value: 'POINTS', label: 'Premier à N points' },
              { value: 'MATCHES', label: 'N matchs joués' },
            ]}
            value={endKind}
            onChange={setEndKind}
          />
          {endKind !== 'MANUAL' ? (
            <View style={styles.grow}>
              <Field
                label="N"
                value={endValue}
                keyboardType="number-pad"
                onChangeText={setEndValue}
              />
            </View>
          ) : null}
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
  area: { minHeight: 160, textAlignVertical: 'top' },
  meta: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})
