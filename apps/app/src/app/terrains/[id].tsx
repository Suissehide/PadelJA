import { Button, colors, Field, fonts, rules } from '@padelja/design-system'
import { launchQueue, type QueueItem } from '@padelja/scheduler'
import type { pendingScoresSchema, ScheduleView } from '@padelja/shared'
import { useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import type { z } from 'zod'
import { formatScore, operationId } from '@/components/ScoreEntry'
import { DeskBody, deskScreen, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { useLive } from '@/lib/live'

type PendingScores = z.infer<typeof pendingScoresSchema>

const minutes = (iso: string | null) => (iso ? Date.parse(iso) / 60_000 : null)

/** Terrains en temps réel et file de lancement : piste libre → match prêt proposé, lancement en un geste (id = tournoi). */
export default function CourtsScreen() {
  const desktop = useDesktop()
  const { id } = useLocalSearchParams<{ id: string }>()
  const [view, setView] = useState<ScheduleView | null>(null)
  const [present, setPresent] = useState<Set<string>>(new Set())
  const [selected, setSelected] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [proposals, setProposals] = useState<PendingScores>([])
  const [now, setNow] = useState(Date.now())
  const [maxWait, setMaxWait] = useState('60')
  const [confirm, setConfirm] = useState<{
    matchId: string
    courtId: string
    reasons: string[]
  } | null>(null)

  const load = useCallback(async () => {
    const path = { params: { path: { tournamentId: id } } }
    const [s, c, p] = await Promise.all([
      api.GET('/tournaments/{tournamentId}/schedule', path),
      api.GET('/tournaments/{tournamentId}/convocations', path),
      api.GET('/tournaments/{tournamentId}/score-proposals', path),
    ])
    setProposals(p.data ?? [])
    if (!s.data || !c.data) return setError(errorMessage(s.error ?? c.error))
    const today = new Date().toDateString()
    setView(s.data)
    setPresent(
      new Set(
        c.data.teams
          .filter((t) => t.checkedInAt && new Date(t.checkedInAt).toDateString() === today)
          .map((t) => t.teamId),
      ),
    )
    setNow(Date.now())
  }, [id])
  useEffect(() => {
    load()
    // Durées écoulées et repos : l'horloge avance même sans événement
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [load])
  useLive(id, 'ja', load)

  /** Score saisi par les joueurs (QR) : le JAP le valide tel quel, ou corrige depuis la feuille du match. */
  async function acceptScore(p: PendingScores[number]) {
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

  /** Lance un match ; repos FFT insuffisant : confirmation explicite, tracée dans le journal. */
  async function start(matchId: string, courtId: string, q: QueueItem | undefined, force = false) {
    const m = view?.matches.find((x) => x.id === matchId)
    if (!m || !q) return
    if (!q.ready && !q.onlyRest) return setError(`Impossible de lancer : ${q.reasons.join(' · ')}`)
    if (!q.ready && !force) return setConfirm({ matchId, courtId, reasons: q.reasons })
    const res = await api.POST('/tournaments/{tournamentId}/matches/{matchId}/start', {
      params: { path: { tournamentId: id, matchId } },
      body: {
        at: new Date().toISOString(),
        version: m.version,
        operationId: operationId(),
        courtId,
        ...(q.ready ? {} : { underRest: q.reasons.join(' · ') }),
      },
    })
    setConfirm(null)
    if (!res.data) return setError(errorMessage(res.error))
    setError(null)
    setSelected(null)
    load()
  }

  if (!view)
    return (
      <SafeAreaView style={styles.page}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {proposals.map((p) => (
          <View key={p.matchId} style={styles.proposal}>
            <Text style={[styles.proposalText, p.dispute && styles.error]}>
              {p.dispute ? 'DÉSACCORD · ' : 'SCORE DES JOUEURS · '}
              {p.label} · {p.teamA} / {p.teamB} · {formatScore(p.score)} (saisi par la paire{' '}
              {p.proposedBy})
            </Text>
            <Button label="Valider" variant="contour" onPress={() => acceptScore(p)} />
          </View>
        ))}
      </SafeAreaView>
    )

  const nowMin = now / 60_000
  const byId = new Map(view.matches.map((m) => [m.id, m]))
  const queue = launchQueue(
    view.matches.map((m) => ({
      id: m.id,
      teams: [m.teamAId, m.teamBId].filter((t): t is string => !!t),
      status: m.status,
      after: m.after,
      restMin: m.restMin,
      scheduledAt: minutes(m.scheduledAt),
      finishedAt: minutes(m.finishedAt),
    })),
    present,
    nowMin,
  )
  const ready = queue.filter((q) => q.ready)
  const live = new Map(
    view.matches.filter((m) => m.status === 'IN_PROGRESS' && m.courtId).map((m) => [m.courtId, m]),
  )
  const free = view.courts.filter((c) => !live.has(c.id))
  // Proposition : le n-ième match prêt pour la n-ième piste libre (finale sur le central si possible)
  const proposal = new Map<string, string>()
  const pool = [...ready]
  for (const c of [...free].sort((a, b) => Number(b.central) - Number(a.central))) {
    const i = Math.max(0, c.central ? pool.findIndex((q) => byId.get(q.id)?.final) : 0)
    const q = pool.splice(i, 1)[0]
    if (q) proposal.set(c.id, q.id)
  }
  const title = (mid: string) => {
    const m = byId.get(mid)
    return m ? `${m.eventLabel} · ${m.label} · ${m.teamA ?? '?'} × ${m.teamB ?? '?'}` : ''
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <View style={[styles.header, desktop && deskScreen.header]}>
          <Text style={[styles.kicker, desktop && deskScreen.kicker]}>
            {live.size} EN COURS · {free.length} LIBRE{free.length > 1 ? 'S' : ''} · {ready.length}{' '}
            PRÊT{ready.length > 1 ? 'S' : ''}
          </Text>
          <Text style={[styles.title, desktop && deskScreen.title]}>Terrains</Text>
        </View>
        <DeskBody desktop={desktop}>
          <View style={styles.small}>
            <Field
              label="Alerte attente (min)"
              value={maxWait}
              onChangeText={setMaxWait}
              keyboardType="number-pad"
            />
          </View>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {confirm ? (
            <View style={styles.confirm}>
              <Text style={styles.error}>
                Repos FFT insuffisant ({confirm.reasons.join(' · ')}) : {title(confirm.matchId)}
              </Text>
              <View style={styles.inline}>
                <Button
                  label="Lancer malgré le repos"
                  variant="contour"
                  onPress={() =>
                    start(
                      confirm.matchId,
                      confirm.courtId,
                      queue.find((q) => q.id === confirm.matchId),
                      true,
                    )
                  }
                />
                <Button label="Annuler" variant="discret" onPress={() => setConfirm(null)} />
              </View>
            </View>
          ) : null}
          {selected ? (
            <Text style={styles.label}>Touche une piste libre pour lancer : {title(selected)}</Text>
          ) : null}
          <View style={styles.tiles}>
            {view.courts.map((c) => {
              const m = live.get(c.id)
              const late = m?.startedAt && nowMin - (minutes(m.startedAt) ?? 0) > m.durationMin
              const next = selected ?? proposal.get(c.id)
              return (
                <View
                  key={c.id}
                  style={[
                    styles.tile,
                    m ? styles.tileLive : styles.tileFree,
                    late && styles.tileLate,
                  ]}
                >
                  <Text style={[styles.court, m && styles.onDark]}>
                    {c.name}
                    {c.central ? ' ★' : ''}
                  </Text>
                  {m ? (
                    <>
                      <Text style={[styles.meta, styles.onDark]} numberOfLines={2}>
                        {title(m.id)}
                      </Text>
                      <Text style={[styles.big, styles.onDark]}>
                        {Math.round(nowMin - (minutes(m.startedAt) ?? nowMin))} min
                        {late ? ' · en retard' : ''}
                      </Text>
                    </>
                  ) : (
                    <>
                      <Text style={styles.big}>Libre</Text>
                      {next ? (
                        <>
                          <Text style={styles.meta} numberOfLines={2}>
                            {title(next)}
                          </Text>
                          <Button
                            label="Lancer"
                            onPress={() =>
                              start(
                                next,
                                c.id,
                                queue.find((q) => q.id === next),
                              )
                            }
                          />
                        </>
                      ) : (
                        <Text style={styles.meta}>Aucun match prêt</Text>
                      )}
                    </>
                  )}
                </View>
              )
            })}
          </View>

          <Text style={styles.section}>File de lancement</Text>
          {queue.map((q) => (
            <Pressable
              key={q.id}
              onPress={() => setSelected(selected === q.id ? null : q.id)}
              style={[styles.row, selected === q.id && styles.rowSelected]}
            >
              <Text style={[styles.tag, q.ready ? styles.tagReady : styles.tagWait]}>
                {q.ready ? 'PRÊT' : 'ATTENTE'}
              </Text>
              <View style={styles.grow}>
                <Text style={styles.label}>{title(q.id)}</Text>
                <Text style={styles.meta}>
                  {byId.get(q.id)?.scheduledAt
                    ? `Prévu ${new Date(byId.get(q.id)?.scheduledAt ?? '').toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
                    : 'Non programmé'}
                  {q.reasons.length ? ` · ${q.reasons.join(' · ')}` : ''}
                </Text>
                {q.waitingMin !== null ? (
                  <Text
                    style={q.waitingMin > Number(maxWait || Infinity) ? styles.error : styles.meta}
                  >
                    Attente {q.waitingMin} min
                    {q.waitingMin > Number(maxWait || Infinity)
                      ? ' : à faire jouer en priorité'
                      : ''}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          ))}
        </DeskBody>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  proposal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: rules.ligne,
    borderColor: colors.encre,
    padding: 10,
  },
  proposalText: { flex: 1, fontFamily: fonts.monoMedium, fontSize: 13, color: colors.encre },
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, width: '100%' },
  header: {
    borderBottomWidth: rules.section,
    borderColor: colors.encre,
    paddingBottom: 12,
    gap: 6,
  },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
  title: { fontFamily: fonts.display, fontSize: 48, color: colors.encre },
  section: { fontFamily: fonts.display, fontSize: 28, color: colors.encre, marginTop: 8 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: {
    width: 240,
    minHeight: 170,
    padding: 12,
    gap: 6,
    borderWidth: 2,
    borderColor: colors.encre,
  },
  tileFree: { backgroundColor: colors.blanc },
  tileLive: { backgroundColor: colors.encre },
  tileLate: { borderColor: colors.alerte, borderWidth: 4 },
  court: {
    fontFamily: fonts.monoBold,
    fontSize: 14,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  onDark: { color: colors.papier },
  big: { fontFamily: fonts.display, fontSize: 28, color: colors.encre },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: rules.ligne,
    borderColor: colors.grisFond,
    paddingVertical: 8,
  },
  rowSelected: { backgroundColor: colors.grisFond },
  tag: {
    fontFamily: fonts.monoBold,
    fontSize: 11,
    paddingHorizontal: 6,
    paddingVertical: 2,
    width: 72,
    textAlign: 'center',
  },
  tagReady: { backgroundColor: colors.encre, color: colors.papier },
  tagWait: { borderWidth: 1, borderColor: colors.grisTexte, color: colors.grisTexte },
  grow: { flex: 1, gap: 2 },
  small: { width: 200 },
  inline: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  confirm: {
    gap: 8,
    borderWidth: 2,
    borderColor: colors.alerte,
    padding: 12,
    backgroundColor: colors.blanc,
  },
  label: {
    fontFamily: fonts.monoMedium,
    fontSize: 13,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  meta: { fontFamily: fonts.mono, fontSize: 12, color: colors.grisTexte },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})
