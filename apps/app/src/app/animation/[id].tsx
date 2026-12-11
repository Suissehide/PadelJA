import { Button, colors, Field, fonts, rules } from '@padelja/design-system'
import { ANIMATION_FORMAT_LABELS, type Animation } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { api, errorMessage } from '@/lib/api'

/** Minuteur du round : temps restant depuis le lancement du round. */
function useCountdown(startedAt: string | undefined, minutes: number) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  if (!startedAt) return null
  const left = Math.round((new Date(startedAt).getTime() + minutes * 60_000 - now) / 1000)
  const abs = Math.abs(left)
  return `${left < 0 ? '+' : ''}${Math.floor(abs / 60)}:${String(abs % 60).padStart(2, '0')}`
}

/** Conduite d'une animation (PJA-74) : round en cours, scores, round suivant, classement. */
export default function AnimationScreen() {
  const { id, club } = useLocalSearchParams<{ id: string; club: string }>()
  const [a, setA] = useState<Animation | null>(null)
  const [draft, setDraft] = useState<Record<number, { a: string; b: string }>>({})
  const [error, setError] = useState<string | null>(null)
  const path = { clubId: club, id }
  const apply = (res: { data?: Animation; error?: unknown }) => {
    if (res.data) {
      setA(res.data)
      setError(null)
    } else setError(errorMessage(res.error as never))
  }

  const load = useCallback(() => {
    api
      .GET('/clubs/{clubId}/animations/{id}', { params: { path: { clubId: club, id } } })
      .then((res) => (res.data ? setA(res.data) : setError(errorMessage(res.error))))
  }, [club, id])
  useEffect(load, [load])

  const roundIndex = (a?.rounds.length ?? 0) - 1
  const round = a?.rounds[roundIndex]
  const timer = useCountdown(round?.startedAt, a?.roundMinutes ?? 15)
  const name = (uid: string) => a?.units.find((u) => u.id === uid)?.name ?? uid

  async function next() {
    apply(await api.POST('/clubs/{clubId}/animations/{id}/rounds', { params: { path } }))
    setDraft({})
  }
  async function save(court: number) {
    const d = draft[court]
    if (!d) return
    apply(
      await api.PUT('/clubs/{clubId}/animations/{id}/score', {
        params: { path },
        body: { round: roundIndex, court, scoreA: Number(d.a) || 0, scoreB: Number(d.b) || 0 },
      }),
    )
  }
  async function finish() {
    apply(await api.POST('/clubs/{clubId}/animations/{id}/finish', { params: { path } }))
  }

  if (!a)
    return (
      <SafeAreaView style={styles.page}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </SafeAreaView>
    )
  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.kicker}>
            {ANIMATION_FORMAT_LABELS[a.format].toUpperCase()} · {a.units.length}{' '}
            {a.teams ? 'ÉQUIPES' : 'JOUEURS'} · {a.courts} PISTES · CODE {a.code}
          </Text>
          <Text style={styles.title}>{a.name}</Text>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <View style={styles.inline}>
          {a.finished ? null : (
            <Button
              label={round ? `Lancer le round ${roundIndex + 2}` : 'Lancer le round 1'}
              onPress={next}
            />
          )}
          <Button
            label="Classement public / TV"
            variant="contour"
            onPress={() => router.push({ pathname: '/a/[code]', params: { code: a.code } })}
          />
          {a.finished || !round ? null : (
            <Button label="Terminer" variant="discret" onPress={finish} />
          )}
        </View>
        {round ? (
          <>
            <Text style={styles.h2}>
              ROUND {roundIndex + 1} {timer ? `· ${timer}` : ''}
            </Text>
            {round.matches.map((m) => (
              <View key={m.court} style={styles.card}>
                <Text style={styles.meta}>PISTE {m.court}</Text>
                <Text style={styles.label}>
                  {m.a.map(name).join(' + ')} contre {m.b.map(name).join(' + ')}
                </Text>
                <View style={styles.inline}>
                  <View style={styles.score}>
                    <Field
                      label="Points A"
                      keyboardType="number-pad"
                      value={draft[m.court]?.a ?? (m.scoreA === null ? '' : String(m.scoreA))}
                      onChangeText={(v) =>
                        setDraft({
                          ...draft,
                          [m.court]: { a: v, b: draft[m.court]?.b ?? String(m.scoreB ?? '') },
                        })
                      }
                    />
                  </View>
                  <View style={styles.score}>
                    <Field
                      label="Points B"
                      keyboardType="number-pad"
                      value={draft[m.court]?.b ?? (m.scoreB === null ? '' : String(m.scoreB))}
                      onChangeText={(v) =>
                        setDraft({
                          ...draft,
                          [m.court]: { a: draft[m.court]?.a ?? String(m.scoreA ?? ''), b: v },
                        })
                      }
                    />
                  </View>
                  <Button label="Valider" variant="contour" onPress={() => save(m.court)} />
                </View>
              </View>
            ))}
            {round.bye.length ? (
              <Text style={styles.meta}>Au repos : {round.bye.map(name).join(', ')}</Text>
            ) : null}
          </>
        ) : null}
        <Text style={styles.h2}>CLASSEMENT</Text>
        {a.standings.map((s, i) => (
          <Text key={s.id} style={styles.label}>
            {i + 1}. {s.name} · {s.points} pts · {s.wins} V / {s.played} J
          </Text>
        ))}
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
  card: { borderWidth: rules.ligne, borderColor: colors.encre, padding: 12, gap: 6 },
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' },
  score: { width: 110 },
  label: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.encre },
  meta: { fontFamily: fonts.mono, fontSize: 13, color: colors.grisTexte },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})
