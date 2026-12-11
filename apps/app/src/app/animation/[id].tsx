import {
  Button,
  Card,
  colors,
  ErrorText,
  Field,
  H2,
  Header,
  Kicker,
  Label,
  Meta,
  Title,
} from '@padelja/design-system'
import { ANIMATION_FORMAT_LABELS, type Animation } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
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
        {error ? <ErrorText>{error}</ErrorText> : null}
      </SafeAreaView>
    )
  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <Header>
          <Kicker>
            {ANIMATION_FORMAT_LABELS[a.format].toUpperCase()} · {a.units.length}{' '}
            {a.teams ? 'ÉQUIPES' : 'JOUEURS'} · {a.courts} PISTES · CODE {a.code}
          </Kicker>
          <Title>{a.name}</Title>
        </Header>
        {error ? <ErrorText>{error}</ErrorText> : null}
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
            <H2>
              ROUND {roundIndex + 1} {timer ? `· ${timer}` : ''}
            </H2>
            {round.matches.map((m) => (
              <Card key={m.court}>
                <Meta>PISTE {m.court}</Meta>
                <Label>
                  {m.a.map(name).join(' + ')} contre {m.b.map(name).join(' + ')}
                </Label>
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
              </Card>
            ))}
            {round.bye.length ? <Meta>Au repos : {round.bye.map(name).join(', ')}</Meta> : null}
          </>
        ) : null}
        <H2>CLASSEMENT</H2>
        {a.standings.map((s, i) => (
          <Label key={s.id}>
            {i + 1}. {s.name} · {s.points} pts · {s.wins} V / {s.played} J
          </Label>
        ))}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 720, width: '100%', alignSelf: 'center' },
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' },
  score: { width: 110 },
})
