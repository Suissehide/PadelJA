import { Button, colors, fonts, rules } from '@padelja/design-system'
import { type Dashboard, dashboard } from '@padelja/scheduler'
import type { pendingScoresSchema, ScheduleView } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import type { z } from 'zod'
import { LiveBoard } from '@/components/LiveBoard'
import { operationId } from '@/components/ScoreEntry'
import { useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { useLive } from '@/lib/live'

const hhmm = (iso: string) =>
  new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })

/** Tableau de bord jour J (PJA-63) : avancement par épreuve, rythme, retard, heure de fin estimée. */
export default function DayScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const [d, setD] = useState<Dashboard | null>(null)
  const [limit, setLimit] = useState('')
  const [error, setError] = useState<string | null>(null)
  const desktop = useDesktop()
  const [view, setView] = useState<ScheduleView | null>(null)
  const [pending, setPending] = useState<z.infer<typeof pendingScoresSchema>>([])
  const [present, setPresent] = useState<Set<string>>(new Set())

  const load = useCallback(async () => {
    const path = { params: { path: { tournamentId: id } } }
    const [res, p, c] = await Promise.all([
      api.GET('/tournaments/{tournamentId}/schedule', path),
      desktop ? api.GET('/tournaments/{tournamentId}/score-proposals', path) : null,
      desktop ? api.GET('/tournaments/{tournamentId}/convocations', path) : null,
    ])
    if (!res.data) return setError(errorMessage(res.error))
    setView(res.data)
    setPending(p?.data ?? [])
    const today = new Date().toDateString()
    setPresent(
      new Set(
        (c?.data?.teams ?? [])
          .filter((t) => t.checkedInAt && new Date(t.checkedInAt).toDateString() === today)
          .map((t) => t.teamId),
      ),
    )
    const [h, m] = res.data.dayEndsAt.split(':').map(Number)
    const end = new Date()
    end.setHours(h ?? 23, m ?? 0, 0, 0)
    setLimit(res.data.dayEndsAt)
    setD(dashboard(res.data.matches, res.data.courts.length, new Date(), end))
  }, [id, desktop])
  useEffect(() => {
    load()
    // Fin estimée : l'horloge avance même sans score
    const timer = setInterval(load, 60_000)
    return () => clearInterval(timer)
  }, [load])
  useLive(id, 'ja', load)

  /** Score saisi par les joueurs : validé tel quel par le JAP. */
  async function accept(p: z.infer<typeof pendingScoresSchema>[number]) {
    const res = await api.PUT('/tournaments/{tournamentId}/matches/{matchId}/score', {
      params: { path: { tournamentId: id, matchId: p.matchId } },
      body: {
        at: new Date().toISOString(),
        score: p.score,
        version: p.version,
        operationId: operationId(),
      },
    })
    setError(res.data ? null : errorMessage(res.error))
    load()
  }

  const finished = !!d && d.total > 0 && d.done === d.total
  if (desktop && d && view)
    return (
      <LiveBoard
        tournamentId={id}
        view={view}
        d={d}
        pending={pending}
        present={present}
        onAccept={accept}
      />
    )
  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.kicker}>
            {d ? `${d.done} / ${d.total} MATCHS · ${d.lastHour} DANS LA DERNIÈRE HEURE` : ''}
          </Text>
          <Text style={styles.title}>{finished ? 'Bilan' : 'Jour J'}</Text>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {d ? (
          <>
            <View style={styles.tiles}>
              <View style={[styles.tile, d.late && styles.tileLate]}>
                <Text style={styles.meta}>{finished ? 'FIN RÉELLE' : 'FIN ESTIMÉE'}</Text>
                <Text style={[styles.big, d.late && styles.alert]}>
                  {d.estimatedEnd ? hhmm(d.estimatedEnd) : '—'}
                </Text>
                <Text style={styles.meta}>limite {limit}</Text>
              </View>
              <View style={styles.tile}>
                <Text style={styles.meta}>RETARD MOYEN</Text>
                <Text style={styles.big}>
                  {d.avgDelayMin > 0 ? `+${d.avgDelayMin}` : d.avgDelayMin} min
                </Text>
              </View>
              <View style={styles.tile}>
                <Text style={styles.meta}>DURÉE MOYENNE</Text>
                <Text style={styles.big}>{d.avgDurationMin} min</Text>
              </View>
            </View>
            {d.late ? (
              <View style={styles.alertBox}>
                <Text style={styles.alert}>
                  Fin estimée après {limit} : raccourcir un format, ouvrir une piste ou replanifier.
                </Text>
                <Button
                  label="Replanifier"
                  onPress={() => router.push({ pathname: '/planning/[id]', params: { id } })}
                />
              </View>
            ) : null}
            {d.events.map((e) => (
              <View key={e.eventId} style={styles.row}>
                <View style={styles.grow}>
                  <Text style={styles.label}>{e.label}</Text>
                  <View style={styles.bar}>
                    <View style={[styles.fill, { flex: e.done }]} />
                    <View style={{ flex: e.total - e.done }} />
                  </View>
                </View>
                <Text style={styles.label}>
                  {e.done}/{e.total}
                </Text>
              </View>
            ))}
          </>
        ) : null}
        <Button
          label="Retour au tournoi"
          variant="discret"
          onPress={() => router.replace({ pathname: '/tournoi/[id]', params: { id } })}
        />
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 820, width: '100%', alignSelf: 'center' },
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
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { borderWidth: rules.ligne, borderColor: colors.encre, padding: 12, minWidth: 160, gap: 4 },
  tileLate: { borderColor: colors.alerte, borderWidth: 2 },
  big: { fontFamily: fonts.display, fontSize: 36, color: colors.encre },
  alert: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.alerte },
  alertBox: { gap: 8, borderLeftWidth: 4, borderLeftColor: colors.alerte, paddingLeft: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  grow: { flex: 1, gap: 4 },
  bar: { flexDirection: 'row', height: 10, borderWidth: 1, borderColor: colors.encre },
  fill: { backgroundColor: colors.encre },
  label: {
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  meta: { fontFamily: fonts.mono, fontSize: 12, color: colors.grisTexte },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})
