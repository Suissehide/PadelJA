import {
  Button,
  Card,
  colors,
  Field,
  fonts,
  Header,
  Kicker,
  Label,
  Meta,
  Title,
  useToastError,
} from '@padelja/design-system'
import type { ScheduleView } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { BackButton } from '@/components/BackButton'
import { DeskBody, deskScreen, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { localeTag, tr } from '@/lib/i18n'
import { useLive } from '@/lib/live'

const hhmm = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString(localeTag(), { hour: '2-digit', minute: '2-digit' }) : ''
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
  const [, setError] = useToastError()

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
          <Kicker style={desktop && deskScreen.kicker}>{tr('durees.jour')}</Kicker>
          <Title style={desktop && deskScreen.title}>{tr('durees.dureesReelles')}</Title>
        </Header>
        <DeskBody desktop={desktop}>
          {view?.durations.map((d) => (
            <Card key={d.format}>
              <Text style={styles.name}>{tr('durees.format', { format: d.format })}</Text>
              <Meta>
                {tr('durees.prevuMin', {
                  defaultMin: d.defaultMin,
                  text:
                    d.realMin === null
                      ? tr('durees.aucunMatchTermine')
                      : tr.n('durees.reelMinSurMatch', d.samples, { realMin: d.realMin }),
                })}
              </Meta>
              <Meta>
                {d.applied ? tr('durees.ecartPlus10Duree') : tr('durees.planningGardeDureePrevue')}
              </Meta>
            </Card>
          ))}
          <Text style={styles.section}>{tr('durees.matchsLances')}</Text>
          {timed.length ? null : <Meta>{tr('durees.aucunMatchLance')}</Meta>}
          {timed.map((m) => {
            const e = edit[m.id]
            return (
              <Card key={m.id}>
                <Label>
                  {tr.label(m.eventLabel)} · {tr.label(m.label)}
                </Label>
                <Meta numberOfLines={2}>
                  {m.teamA} — {m.teamB}
                </Meta>
                {e ? (
                  <View style={styles.inline}>
                    <View style={styles.time}>
                      <Field
                        label={tr('durees.debut')}
                        value={e.start}
                        onChangeText={(start) => setEdit({ ...edit, [m.id]: { ...e, start } })}
                      />
                    </View>
                    {m.finishedAt ? (
                      <View style={styles.time}>
                        <Field
                          label={tr('durees.fin')}
                          value={e.end}
                          onChangeText={(end) => setEdit({ ...edit, [m.id]: { ...e, end } })}
                        />
                      </View>
                    ) : null}
                    <Button
                      label={tr('common.save')}
                      onPress={() => save(m.id, m.startedAt as string, m.finishedAt)}
                    />
                  </View>
                ) : (
                  <View style={styles.inline}>
                    <Label>
                      {hhmm(m.startedAt)} → {m.finishedAt ? hhmm(m.finishedAt) : tr('ja.cours')}
                      {m.startedAt && m.finishedAt
                        ? ` · ${minutes(m.startedAt, m.finishedAt)} min`
                        : ''}
                    </Label>
                    <Button
                      label={tr('ja.corriger')}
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
          <BackButton
            label={tr('ja.retourPlanning')}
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
