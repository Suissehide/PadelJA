import {
  Button,
  Card,
  colors,
  ErrorText,
  Field,
  fonts,
  Header,
  Kicker,
  Label,
  Meta,
  Title,
} from '@padelja/design-system'
import type { ScheduleView } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DeskBody, deskScreen, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { useLive } from '@/lib/live'

const hhmm = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : ''
/** « 14:05 » le même jour que `ref` → ISO. */
function atTime(ref: string, value: string) {
  const [h, m] = value.split(':').map(Number)
  const d = new Date(ref)
  d.setHours(h ?? 0, m ?? 0, 0, 0)
  return d.toISOString()
}
const minutes = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 60_000)

/** Durées réelles (PJA-89) : moyenne par format, heures de début et de fin corrigeables par le JAP. */
export default function DurationsScreen() {
  const desktop = useDesktop()
  const { id } = useLocalSearchParams<{ id: string }>()
  const [view, setView] = useState<ScheduleView | null>(null)
  const [edit, setEdit] = useState<Record<string, { start: string; end: string }>>({})
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const res = await api.GET('/tournaments/{tournamentId}/schedule', {
      params: { path: { tournamentId: id } },
    })
    if (res.data) setView(res.data)
    else setError(errorMessage(res.error))
  }, [id])
  useEffect(() => {
    load()
  }, [load])
  useLive(id, 'ja', load)

  async function save(matchId: string, startedAt: string, finishedAt: string | null) {
    const e = edit[matchId]
    if (!e) return
    const res = await api.PATCH('/tournaments/{tournamentId}/matches/{matchId}/times', {
      params: { path: { tournamentId: id, matchId } },
      body: {
        startedAt: atTime(startedAt, e.start),
        finishedAt: finishedAt ? atTime(finishedAt, e.end) : null,
      },
    })
    if (!res.data) return setError(errorMessage(res.error as never))
    setError(null)
    setEdit(({ [matchId]: _, ...rest }) => rest)
    load()
  }

  const timed = (view?.matches ?? [])
    .filter((m) => m.startedAt)
    .sort((a, b) => (b.startedAt ?? '').localeCompare(a.startedAt ?? ''))

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <Header style={desktop && deskScreen.header}>
          <Kicker style={desktop && deskScreen.kicker}>JOUR J</Kicker>
          <Title style={desktop && deskScreen.title}>Durées réelles</Title>
        </Header>
        <DeskBody desktop={desktop}>
          {error ? <ErrorText>{error}</ErrorText> : null}
          {view?.durations.map((d) => (
            <Card key={d.format}>
              <Text style={styles.name}>Format {d.format}</Text>
              <Meta>
                Prévu {d.defaultMin} min ·{' '}
                {d.realMin === null
                  ? 'aucun match terminé'
                  : `réel ${d.realMin} min sur ${d.samples} match${d.samples > 1 ? 's' : ''}`}
              </Meta>
              <Meta>
                {d.applied
                  ? 'Écart de plus de 10 % : la durée réelle sert à la suite du planning.'
                  : 'Le planning garde la durée prévue (écart sous 10 % ou moins de 3 matchs).'}
              </Meta>
            </Card>
          ))}
          <Text style={styles.section}>MATCHS LANCÉS</Text>
          {timed.length ? null : <Meta>Aucun match lancé.</Meta>}
          {timed.map((m) => {
            const e = edit[m.id]
            return (
              <Card key={m.id}>
                <Label>
                  {m.eventLabel} · {m.label}
                </Label>
                <Meta numberOfLines={2}>
                  {m.teamA} — {m.teamB}
                </Meta>
                {e ? (
                  <View style={styles.inline}>
                    <View style={styles.time}>
                      <Field
                        label="Début"
                        value={e.start}
                        onChangeText={(start) => setEdit({ ...edit, [m.id]: { ...e, start } })}
                      />
                    </View>
                    {m.finishedAt ? (
                      <View style={styles.time}>
                        <Field
                          label="Fin"
                          value={e.end}
                          onChangeText={(end) => setEdit({ ...edit, [m.id]: { ...e, end } })}
                        />
                      </View>
                    ) : null}
                    <Button
                      label="Enregistrer"
                      onPress={() => save(m.id, m.startedAt as string, m.finishedAt)}
                    />
                  </View>
                ) : (
                  <View style={styles.inline}>
                    <Label>
                      {hhmm(m.startedAt)} → {m.finishedAt ? hhmm(m.finishedAt) : 'en cours'}
                      {m.startedAt && m.finishedAt
                        ? ` · ${minutes(m.startedAt, m.finishedAt)} min`
                        : ''}
                    </Label>
                    <Button
                      label="Corriger"
                      variant="discret"
                      onPress={() =>
                        setEdit({
                          ...edit,
                          [m.id]: { start: hhmm(m.startedAt), end: hhmm(m.finishedAt) },
                        })
                      }
                    />
                  </View>
                )}
              </Card>
            )
          })}
          <Button
            label="Retour au planning"
            variant="discret"
            onPress={() => router.replace({ pathname: '/planning/[id]', params: { id } })}
          />
        </DeskBody>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 10, maxWidth: 720, width: '100%' },
  section: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    letterSpacing: 0.7,
    color: colors.encre,
    marginTop: 12,
  },
  name: { fontFamily: fonts.display, fontSize: 22, color: colors.encre },
  inline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  time: { width: 110 },
})
