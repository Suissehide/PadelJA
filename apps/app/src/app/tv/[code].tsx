import { colors, fonts } from '@padelja/design-system'
import type { PublicLive } from '@padelja/shared'
import { useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Platform, StyleSheet, Text, View } from 'react-native'
import { api } from '@/lib/api'
import { useLive } from '@/lib/live'

/** Durée de chaque vue avant rotation. */
const ROTATE_MS = 15_000
const VIEWS = ['Pistes', 'À suivre', 'Classements'] as const
const hour = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Europe/Paris',
      })
    : '--:--'
const score = (s: { a: number; b: number }[] | null) =>
  s ? s.map((x) => `${x.a}-${x.b}`).join('  ') : ''

/**
 * Mode TV (/tv/CODE) : plein écran pour l'écran du club, lisible à 10 m (texte ≥ 48 px en 1080p).
 * Rotation pistes → à suivre → classements, direct par le canal public, écran maintenu allumé.
 */
export default function TvScreen() {
  const { code } = useLocalSearchParams<{ code: string }>()
  const [view, setView] = useState<PublicLive | null>(null)
  const [i, setI] = useState(0)

  const load = useCallback(async () => {
    const res = await api.GET('/public/tournaments/{code}/live', {
      params: { path: { code: code.toUpperCase() } },
    })
    if (res.data) setView(res.data)
  }, [code])
  useEffect(() => {
    load()
    const refresh = setInterval(load, 30_000)
    const rotate = setInterval(() => setI((x) => x + 1), ROTATE_MS)
    return () => {
      clearInterval(refresh)
      clearInterval(rotate)
    }
  }, [load])
  useLive(view?.tournament.id, 'public', load)

  // Écran allumé (navigateur de TV, PC branché) ; redemandé quand l'onglet revient au premier plan
  useEffect(() => {
    if (Platform.OS !== 'web' || !('wakeLock' in navigator)) return
    const lock = () => navigator.wakeLock.request('screen').catch(() => {})
    lock()
    document.addEventListener('visibilitychange', lock)
    return () => document.removeEventListener('visibilitychange', lock)
  }, [])

  if (!view) return <View style={styles.page} />
  const current = VIEWS[i % VIEWS.length]
  const playing = new Map(
    view.matches.filter((m) => m.status === 'IN_PROGRESS').map((m) => [m.court, m]),
  )
  const next = view.matches
    .filter((m) => ['PENDING', 'READY', 'CALLED'].includes(m.status) && m.teamA && m.teamB)
    .slice(0, 6)
  const results = view.events.flatMap((e) => [
    ...(e.pools?.pools ?? []).map((p) => ({
      title: `${e.label} · Poule ${p.name}`,
      lines: p.standings.map(
        (s) => `${s.rank}. ${p.teams.find((t) => t.teamId === s.teamId)?.label}  ${s.points} pts`,
      ),
    })),
    ...(e.draw
      ? [
          {
            title: `${e.label} · Tableau`,
            lines: e.draw.matches
              .filter((m) => m.score || m.walkover)
              .slice(-6)
              .map((m) => {
                const won = m.winnerId === m.teamAId
                return `${won ? m.teamA : m.teamB} bat ${won ? m.teamB : m.teamA}  ${m.walkover ? 'W.O.' : score(m.score)}`
              }),
          },
        ]
      : []),
  ])
  const block = results[Math.floor(i / VIEWS.length) % Math.max(results.length, 1)]

  return (
    <View style={styles.page}>
      <View style={styles.top}>
        <Text style={styles.brand} numberOfLines={1}>
          {view.tournament.name}
        </Text>
        <Text style={styles.view}>{current}</Text>
      </View>
      {current === 'Pistes' ? (
        <View style={styles.grid}>
          {view.courts.map((c) => {
            const m = playing.get(c)
            return (
              <View key={c} style={[styles.court, m ? styles.courtOn : null]}>
                <Text style={[styles.courtName, m ? styles.ink : null]}>{c}</Text>
                <Text style={[styles.line, m ? styles.ink : null]} numberOfLines={2}>
                  {m ? `${m.teamA}\n${m.teamB}` : 'Libre'}
                </Text>
                {m ? (
                  <Text style={styles.small}>
                    {m.eventLabel} · {m.label}
                  </Text>
                ) : null}
              </View>
            )
          })}
        </View>
      ) : current === 'À suivre' ? (
        <View style={styles.list}>
          {next.length ? null : <Text style={styles.line}>Pas de match à venir</Text>}
          {next.map((m) => (
            <View key={m.id} style={styles.row}>
              <Text style={styles.time}>{hour(m.scheduledAt)}</Text>
              <Text style={[styles.line, styles.grow]} numberOfLines={1}>
                {m.teamA} — {m.teamB}
              </Text>
              <Text style={styles.time}>{m.court ?? ''}</Text>
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.list}>
          <Text style={styles.view}>{block?.title ?? 'Classements à venir'}</Text>
          {block?.lines.map((l) => (
            <Text key={l} style={styles.line} numberOfLines={1}>
              {l}
            </Text>
          ))}
        </View>
      )}
      <Text style={styles.foot}>
        Suis le tournoi sur ton téléphone : code {view.tournament.code}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.encre, padding: 48, gap: 32 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 24 },
  brand: { flex: 1, fontFamily: fonts.display, fontSize: 96, color: colors.papier },
  view: {
    fontFamily: fonts.display,
    fontSize: 56,
    color: colors.papier,
    textTransform: 'uppercase',
  },
  grid: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 24 },
  court: {
    flexGrow: 1,
    flexBasis: '30%',
    minHeight: 220,
    borderWidth: 4,
    borderColor: colors.papier,
    padding: 24,
    gap: 8,
  },
  courtOn: { backgroundColor: colors.papier },
  courtName: { fontFamily: fonts.display, fontSize: 64, color: colors.papier },
  ink: { color: colors.encre },
  list: { flex: 1, gap: 20 },
  row: { flexDirection: 'row', alignItems: 'baseline', gap: 32 },
  grow: { flex: 1 },
  time: { fontFamily: fonts.monoBold, fontSize: 56, color: colors.papier },
  line: {
    fontFamily: fonts.monoMedium,
    fontSize: 52,
    color: colors.papier,
    textTransform: 'uppercase',
  },
  small: { fontFamily: fonts.mono, fontSize: 32, color: colors.grisTexte },
  foot: { fontFamily: fonts.monoBold, fontSize: 36, color: colors.papier },
})
