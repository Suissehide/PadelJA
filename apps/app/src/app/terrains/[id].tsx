import {
  Button,
  colors,
  ErrorText,
  Field,
  fonts,
  Header,
  Icon,
  KeyFigures,
  Kicker,
  Meta,
  rules,
  Star,
  Title,
  useToast,
  useToastError,
} from '@padelja/design-system'
import { dashboard, launchQueue, type QueueItem } from '@padelja/scheduler'
import type { MatchCallResult, pendingScoresSchema, ScheduleView } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import type { z } from 'zod'
import { formatScore, operationId } from '@/components/ScoreEntry'
import { DeskBody, deskScreen, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { localeTag, tr } from '@/lib/i18n'
import { useLive } from '@/lib/live'

type PendingScores = z.infer<typeof pendingScoresSchema>

const minutes = (iso: string | null) => (iso ? Date.parse(iso) / 60_000 : null)
/** Après le lancement, une paire pas pointée est signalée « pas encore là » pendant ce temps. */
const RECALL_WINDOW_MIN = 30

/** Ce qui est parti au rappel, en une phrase. */
function sentSummary(r: MatchCallResult) {
  const parts = [
    r.push ? tr.n('terrains.notification', r.push) : null,
    r.sms ? `${r.sms} SMS` : null,
  ].filter(Boolean)
  const issue =
    r.smsIssue === 'NO_CREDITS'
      ? tr('terrains.plusCreditSms')
      : r.smsIssue === 'NO_PHONE'
        ? tr('terrains.aucunNumeroPourSms')
        : null
  if (!parts.length)
    return tr('terrains.rappelPersonnePrevenirAucun', { issue: issue ? ` (${issue})` : '' })
  return tr('terrains.rappelEnvoye', { names: parts.join(', '), issue: issue ? ` · ${issue}` : '' })
}

/** Terrains en temps réel et file de lancement : piste libre → match prêt proposé, lancement en un geste (id = tournoi). */
export default function CourtsScreen() {
  const desktop = useDesktop()
  const { id } = useLocalSearchParams<{ id: string }>()
  const [view, setView] = useState<ScheduleView | null>(null)
  const [present, setPresent] = useState<Set<string>>(new Set())
  const [selected, setSelected] = useState<string | null>(null)
  const [, setError] = useToastError()
  const toast = useToast()
  const [proposals, setProposals] = useState<PendingScores>([])
  const [now, setNow] = useState(Date.now())
  const [maxWait, setMaxWait] = useState('60')
  const [allCourts, setAllCourts] = useState(false)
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

  /** Rappel d'un match lancé : aux paires pas encore pointées (ou aux deux), selon les réglages d'appel. */
  async function recall(matchId: string, teamIds: string[]) {
    const res = await api.POST('/tournaments/{tournamentId}/matches/{matchId}/recall', {
      params: { path: { tournamentId: id, matchId } },
      body: teamIds.length ? { teamIds } : {},
    })
    if (!res.data) return setError(errorMessage(res.error))
    toast.info(sentSummary(res.data))
  }

  /** Lance un match ; repos FFT insuffisant : confirmation explicite, tracée dans le journal. */
  async function start(matchId: string, courtId: string, q: QueueItem | undefined, force = false) {
    const m = view?.matches.find((x) => x.id === matchId)
    if (!m || !q) return
    if (!q.ready && !q.onlyRest)
      return setError(
        tr('terrains.impossibleLancer', { names: q.reasons.map(tr.label).join(' · ') }),
      )
    if (!q.ready && !force) return setConfirm({ matchId, courtId, reasons: q.reasons })
    const res = await api.POST('/tournaments/{tournamentId}/matches/{matchId}/start', {
      params: { path: { tournamentId: id, matchId } },
      body: {
        at: new Date().toISOString(),
        version: m.version,
        operationId: operationId(),
        courtId,
        ...(q.ready ? {} : { underRest: q.reasons.map(tr.label).join(' · ') }),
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
        {proposals.map((p) => (
          <View key={p.matchId} style={styles.proposal}>
            <Text style={[styles.proposalText, p.dispute && styles.error]}>
              {tr('terrains.saisiParPaire', {
                unit: p.dispute ? tr('terrains.desaccord') : tr('terrains.scoreJoueurs'),
                label: tr.label(p.label),
                teamA: p.teamA,
                teamB: p.teamB,
                score: formatScore(p.score),
                proposedBy: p.proposedBy,
              })}
            </Text>
            <Button label={tr('ja.valider')} variant="contour" onPress={() => acceptScore(p)} />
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
  /** Paires d'un match lancé depuis peu et pas encore pointées : à rappeler. */
  const missing = (m: (typeof view.matches)[number]) =>
    m.status === 'IN_PROGRESS' &&
    m.startedAt &&
    nowMin - (minutes(m.startedAt) ?? nowMin) <= RECALL_WINDOW_MIN
      ? [
          m.teamAId && !present.has(m.teamAId) ? { id: m.teamAId, name: m.teamA ?? '?' } : null,
          m.teamBId && !present.has(m.teamBId) ? { id: m.teamBId, name: m.teamB ?? '?' } : null,
        ].filter((x): x is { id: string; name: string } => !!x)
      : []
  const waiting = [...live.values()].filter((m) => missing(m).length)
  // Chiffres du jour (ancien « Tableau de bord ») : joués, fin estimée, retard
  const [endH, endM] = view.dayEndsAt.split(':').map(Number)
  const dayEnd = new Date(now)
  dayEnd.setHours(endH ?? 23, endM ?? 0, 0, 0)
  const day = dashboard(view.matches, view.courts.length, new Date(now), dayEnd)
  const lateDay = day.avgDelayMin >= 10
  const todo = proposals.length + waiting.length + (lateDay ? 1 : 0)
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
    return m
      ? `${tr.label(m.eventLabel)} · ${tr.label(m.label)} · ${m.teamA ?? '?'} × ${m.teamB ?? '?'}`
      : ''
  }

  // Mobile : l'appel du prochain match en grand, la suite en dessous ; « autre piste » ouvre la vue complète
  const [heroCourt, heroMatch] = selected
    ? [free[0]?.id, selected]
    : ([...proposal.entries()][0] ?? [undefined, undefined])
  if (!desktop && !allCourts) {
    const m = heroMatch ? byId.get(heroMatch) : undefined
    const q = queue.find((x) => x.id === heroMatch)
    const court = view.courts.find((c) => c.id === heroCourt)
    const short = court ? court.name.replace(/^piste\s*/i, 'P').toUpperCase() : ''
    const late = m?.scheduledAt ? Math.round(nowMin - (minutes(m.scheduledAt) ?? nowMin)) : 0
    const next = queue.filter((x) => x.id !== heroMatch).slice(0, 8)
    const hhmm = (iso: string | null) =>
      iso
        ? new Date(iso).toLocaleTimeString(localeTag(), { hour: '2-digit', minute: '2-digit' })
        : '—'
    return (
      <SafeAreaView style={styles.page}>
        <ScrollView>
          <View style={styles.mHead}>
            <Text style={styles.mTitle}>{tr('terrains.appel')}</Text>
            <Text style={styles.mCount}>
              {tr.n('terrains.pisteLibreAttente', free.length, { n2: queue.length })}
            </Text>
          </View>
          {proposals.map((p) => (
            <View key={p.matchId} style={styles.pCard}>
              <Text style={[styles.pBand, p.dispute && styles.pBandAlert]}>
                {p.dispute
                  ? tr('terrains.desaccordEntrePaires')
                  : tr('terrains.validerSaisiParJoueurs')}{' '}
                · {tr.label(p.label)}
              </Text>
              {(['a', 'b'] as const).map((side) => {
                const won = p.score.filter((x) => (side === 'a' ? x.a > x.b : x.b > x.a)).length
                const lost = p.score.length - won
                return (
                  <View key={side} style={[styles.pRow, side === 'a' && styles.pRowTop]}>
                    <Text style={[styles.pTeam, won < lost && styles.pLoser]} numberOfLines={1}>
                      {side === 'a' ? p.teamA : p.teamB}
                    </Text>
                    {p.score.map((x, i) => (
                      <Text
                        // biome-ignore lint/suspicious/noArrayIndexKey: sets sans identité
                        key={i}
                        style={[styles.pSet, won < lost && styles.pLoser]}
                      >
                        {x[side]}
                      </Text>
                    ))}
                  </View>
                )
              })}
              <Meta>
                {tr('terrains.saisiParPaireRien', {
                  teamB: p.proposedBy === 'A' ? p.teamA : p.teamB,
                })}
              </Meta>
              {p.dispute ? null : (
                <Button
                  label={tr('terrains.validerPublier')}
                  arrow
                  onPress={() => acceptScore(p)}
                />
              )}
            </View>
          ))}
          {confirm ? (
            <View style={[styles.confirm, styles.mPad]}>
              <ErrorText>
                {tr('terrains.reposFftInsuffisant', {
                  names: confirm.reasons.map(tr.label).join(' · '),
                })}
              </ErrorText>
              <Button
                label={tr('terrains.lancerMalgreRepos')}
                variant="contour"
                onPress={() =>
                  start(
                    confirm.matchId,
                    confirm.courtId,
                    queue.find((x) => x.id === confirm.matchId),
                    true,
                  )
                }
              />
              <Button
                label={tr('common.cancel')}
                variant="discret"
                onPress={() => setConfirm(null)}
              />
            </View>
          ) : null}
          {waiting.length ? (
            <Text style={styles.mSection}>{tr('terrains.appelesPasEncore')}</Text>
          ) : null}
          {waiting.map((w) => {
            const miss = missing(w)
            const courtName = view.courts.find((c) => c.id === w.courtId)?.name ?? ''
            return (
              <View key={w.id} style={styles.mAbsent}>
                <Text style={styles.mKicker}>
                  {tr('terrains.lanceIlYMin', {
                    courtName,
                    nowMin: Math.round(nowMin - (minutes(w.startedAt) ?? nowMin)),
                  })}
                </Text>
                <Text style={styles.mAbsentTeams}>{miss.map((x) => x.name).join(' · ')}</Text>
                <Meta>{tr.n('terrains.pasEncorePointeeAccueil', miss.length)}</Meta>
                <Button
                  label={
                    miss.length > 1
                      ? tr('terrains.rappelerDeuxPaires')
                      : tr('terrains.rappeler', { name: miss[0]?.name })
                  }
                  variant="alerte"
                  onPress={() =>
                    recall(
                      w.id,
                      miss.map((x) => x.id),
                    )
                  }
                />
              </View>
            )
          })}
          {m && court ? (
            <>
              <View style={styles.mHero}>
                <View style={styles.mHeroTop}>
                  <Text style={styles.mKicker}>
                    {tr.label(m.eventLabel)} · {tr.label(m.label)}
                    {m.scheduledAt
                      ? tr('terrains.prevu', { scheduledAt: hhmm(m.scheduledAt) })
                      : ''}
                  </Text>
                  {late > 0 ? (
                    <Text style={styles.mLate}>+{late > 180 ? '3 h' : `${late} min`}</Text>
                  ) : null}
                </View>
                <Text style={styles.mTeams}>{m.teamA}</Text>
                <Text style={styles.mTeams}>× {m.teamB}</Text>
                <View style={styles.mCourtRow}>
                  <Text style={styles.mKicker}>{tr('terrains.surPiste')}</Text>
                  <Text style={styles.mCourt}>{short}</Text>
                </View>
                <Meta>
                  {tr('terrains.joueursPointesPresents', {
                    n: [m.teamAId, m.teamBId].filter((t) => t && present.has(t)).length * 2,
                    names: q?.reasons.length ? ` · ${q.reasons.map(tr.label).join(' · ')}` : '',
                  })}
                </Meta>
              </View>
              <View style={styles.mActions}>
                <Button
                  label={tr('terrains.appelerSur', { short })}
                  arrow
                  onPress={() => start(m.id, court.id, q)}
                />
                <Button
                  label={tr('terrains.choisirAutrePiste')}
                  variant="contour"
                  onPress={() => setAllCourts(true)}
                />
              </View>
            </>
          ) : (
            <View style={styles.mHero}>
              <Text style={styles.mTeams}>
                {free.length ? tr('terrains.aucunMatchPret') : tr('terrains.toutesPistesJouent')}
              </Text>
              <Button
                label={tr('ja.voirPistes')}
                variant="contour"
                onPress={() => setAllCourts(true)}
              />
            </View>
          )}
          {next.length ? <Text style={styles.mSection}>{tr('terrains.ensuite')}</Text> : null}
          {next.map((x) => {
            const nm = byId.get(x.id)
            if (!nm) return null
            const wait = x.waitingMin !== null && x.waitingMin > Number(maxWait || Infinity)
            return (
              <Pressable key={x.id} onPress={() => setSelected(x.id)} style={styles.mRow}>
                <View style={styles.mTime}>
                  <Text style={styles.mHour}>{hhmm(nm.scheduledAt)}</Text>
                  {nm.courtId ? (
                    <Text style={styles.mRowCourt}>
                      {view.courts
                        .find((c) => c.id === nm.courtId)
                        ?.name.replace(/^piste\s*/i, 'P')}
                    </Text>
                  ) : null}
                </View>
                <View style={styles.grow}>
                  <Meta>
                    {tr.label(nm.eventLabel)} · {tr.label(nm.label)}
                  </Meta>
                  <Text style={styles.mRowTeams}>{nm.teamA ?? '?'}</Text>
                  <Text style={styles.mRowTeams}>× {nm.teamB ?? '?'}</Text>
                  <Text style={[styles.mTag, (wait || !x.ready) && styles.mTagAlert]}>
                    {wait
                      ? tr('terrains.attente', {
                          min: (x.waitingMin ?? 0) > 180 ? '+3 h' : `${x.waitingMin} min`,
                        })
                      : x.ready
                        ? tr('ja.pret')
                        : tr.label(x.reasons[0]) || tr('terrains.attente2')}
                  </Text>
                </View>
              </Pressable>
            )
          })}
        </ScrollView>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <Header style={desktop && deskScreen.header}>
          <Kicker style={desktop && deskScreen.kicker}>
            {tr('terrains.cours', {
              n: live.size,
              free: tr.n('terrains.libre', free.length),
              ready: tr.n('terrains.pret', ready.length),
            })}
          </Kicker>
          <Title style={desktop && deskScreen.title}>{tr('ja.terrains')}</Title>
        </Header>
        {/* Chiffres du jour et À faire : ordinateur et téléphone (maquette App M10) */}
        {view.matches.length ? (
          <View style={[styles.today, !desktop && styles.todayPhone]}>
            <KeyFigures
              items={[
                { label: tr('ja.joues'), value: `${day.done}/${day.total}` },
                { label: tr('ja.jeu'), value: live.size },
                {
                  label:
                    day.done === day.total && day.total
                      ? tr('terrains.finReelle')
                      : tr('ja.finEst'),
                  value: day.estimatedEnd
                    ? new Date(day.estimatedEnd).toLocaleTimeString(localeTag(), {
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '—',
                },
                {
                  label: tr('ja.retard'),
                  value: day.avgDelayMin > 0 ? `+${day.avgDelayMin} min` : tr('terrains.heure'),
                },
              ]}
            />
            {todo ? (
              <View style={styles.todo}>
                <Text style={styles.todoTitle}>{tr('ja.faire2', { todo })}</Text>
                {proposals.map((p) => (
                  <View key={p.matchId} style={styles.todoRow}>
                    <Text style={[styles.todoText, p.dispute && styles.error]}>
                      {p.dispute
                        ? tr('terrains.desaccordSurScore')
                        : tr('terrains.scoreSaisiParJoueurs')}{' '}
                      · {tr.label(p.label)} · {p.teamA} / {p.teamB} · {formatScore(p.score)}
                    </Text>
                    {p.dispute ? null : (
                      <Button
                        label={tr('ja.valider')}
                        variant="contour"
                        onPress={() => acceptScore(p)}
                      />
                    )}
                  </View>
                ))}
                {waiting.map((w) => (
                  <View key={w.id} style={styles.todoRow}>
                    <Text style={[styles.todoText, styles.error]}>
                      {tr('terrains.pasEncore', {
                        names: missing(w)
                          .map((x) => x.name)
                          .join(' · '),
                        name: view.courts.find((c) => c.id === w.courtId)?.name,
                      })}
                    </Text>
                    <Button
                      label={tr('ja.rappeler')}
                      variant="alerte"
                      onPress={() =>
                        recall(
                          w.id,
                          missing(w).map((x) => x.id),
                        )
                      }
                    />
                  </View>
                ))}
                {lateDay ? (
                  <View style={styles.todoRow}>
                    <Text style={[styles.todoText, styles.error]}>
                      {tr('terrains.retardMoyenMinAnnoncer', { avgDelayMin: day.avgDelayMin })}
                    </Text>
                    <Button
                      label={tr('ja.replanifier')}
                      variant="contour"
                      onPress={() => router.push({ pathname: '/planning/[id]', params: { id } })}
                    />
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        ) : null}
        <DeskBody desktop={desktop}>
          {desktop ? null : (
            <Button
              label={tr('terrains.retourAppel')}
              variant="discret"
              onPress={() => setAllCourts(false)}
            />
          )}
          <View style={styles.small}>
            <Field
              label={tr('terrains.alerteAttenteMin')}
              value={maxWait}
              onChangeText={setMaxWait}
              keyboardType="number-pad"
            />
          </View>
          {confirm ? (
            <View style={styles.confirm}>
              <ErrorText>
                {tr('terrains.reposFftInsuffisant2', {
                  names: confirm.reasons.map(tr.label).join(' · '),
                  matchId: title(confirm.matchId),
                })}
              </ErrorText>
              <View style={styles.inline}>
                <Button
                  label={tr('terrains.lancerMalgreRepos')}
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
                <Button
                  label={tr('common.cancel')}
                  variant="discret"
                  onPress={() => setConfirm(null)}
                />
              </View>
            </View>
          ) : null}
          {selected ? (
            <Text style={styles.label}>
              {tr('terrains.touchePisteLibrePour', { selected: title(selected) })}
            </Text>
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
                    {tr.label(c.name)}
                    {c.central ? ' ' : ''}
                    {c.central ? (
                      <Icon
                        icon={Star}
                        size={13}
                        color={m ? colors.blanc : colors.encre}
                        fill={m ? colors.blanc : colors.encre}
                      />
                    ) : null}
                  </Text>
                  {m ? (
                    <>
                      <Meta style={styles.onDark} numberOfLines={2}>
                        {title(m.id)}
                      </Meta>
                      {missing(m).length ? (
                        <View style={styles.absent}>
                          <Text style={styles.absentText}>
                            {tr('terrains.pasEncorePointee', {
                              names: missing(m)
                                .map((x) => x.name)
                                .join(' · '),
                            })}
                          </Text>
                          <Button
                            label={tr('ja.rappeler')}
                            variant="alerte"
                            onPress={() =>
                              recall(
                                m.id,
                                missing(m).map((x) => x.id),
                              )
                            }
                          />
                        </View>
                      ) : null}
                      <Text style={[styles.big, styles.onDark]}>
                        {(() => {
                          const d = Math.round(nowMin - (minutes(m.startedAt) ?? nowMin))
                          return d > 180
                            ? tr('terrains.lance', {
                                date: new Date(m.startedAt ?? '').toLocaleTimeString(localeTag(), {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                }),
                              })
                            : `${d} min`
                        })()}
                        {late ? tr('terrains.retard') : ''}
                      </Text>
                    </>
                  ) : (
                    <>
                      <Text style={styles.big}>{tr('terrains.libre2')}</Text>
                      {next ? (
                        <>
                          <Meta numberOfLines={2}>{title(next)}</Meta>
                          <Button
                            label={tr('ja.lancer')}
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
                        <Meta>{tr('terrains.aucunMatchPret')}</Meta>
                      )}
                    </>
                  )}
                </View>
              )
            })}
          </View>

          <Text style={styles.section}>{tr('terrains.fileLancement')}</Text>
          {queue.map((q) => (
            <Pressable
              key={q.id}
              onPress={() => setSelected(selected === q.id ? null : q.id)}
              style={[styles.row, selected === q.id && styles.rowSelected]}
            >
              <Text style={[styles.tag, q.ready ? styles.tagReady : styles.tagWait]}>
                {q.ready ? tr('terrains.pret2') : 'ATTENTE'}
              </Text>
              <View style={styles.grow}>
                <Text style={styles.label}>{title(q.id)}</Text>
                <Meta>
                  {byId.get(q.id)?.scheduledAt
                    ? tr('terrains.prevu2', {
                        date: new Date(byId.get(q.id)?.scheduledAt ?? '').toLocaleTimeString(
                          localeTag(),
                          { hour: '2-digit', minute: '2-digit' },
                        ),
                      })
                    : tr('terrains.nonProgramme')}
                  {q.reasons.length ? ` · ${q.reasons.map(tr.label).join(' · ')}` : ''}
                </Meta>
                {q.waitingMin !== null ? (
                  <Text
                    style={q.waitingMin > Number(maxWait || Infinity) ? styles.error : styles.meta}
                  >
                    {tr('terrains.attenteMin', {
                      waitingMin: q.waitingMin,
                      priority:
                        q.waitingMin > Number(maxWait || Infinity)
                          ? tr('terrains.faireJouerPriorite')
                          : '',
                    })}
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
  today: { gap: 12, paddingHorizontal: 32, paddingTop: 16 },
  todayPhone: { paddingHorizontal: 0, paddingTop: 4 },
  todo: {
    gap: 6,
    padding: 12,
    borderWidth: rules.ligne,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
  },
  todoTitle: {
    fontFamily: fonts.monoBold,
    fontSize: 11,
    letterSpacing: 0.6,
    color: colors.grisTexte,
  },
  todoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
    borderTopWidth: rules.ligne,
    borderColor: colors.grisFond,
  },
  todoText: { flex: 1, fontFamily: fonts.monoBold, fontSize: 13, color: colors.encre },
  absent: { gap: 6, padding: 8, backgroundColor: colors.blanc, alignItems: 'flex-start' },
  absentText: { fontFamily: fonts.monoBold, fontSize: 12, lineHeight: 17, color: colors.alerte },
  mAbsent: {
    marginHorizontal: 16,
    marginBottom: 10,
    padding: 14,
    gap: 6,
    borderWidth: 3,
    borderColor: colors.alerte,
    backgroundColor: colors.blanc,
  },
  mAbsentTeams: {
    fontFamily: fonts.display,
    fontSize: 22,
    lineHeight: 26,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  pCard: { padding: 20, gap: 10, borderBottomWidth: 4, borderColor: colors.encre },
  pBand: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    color: colors.blanc,
    backgroundColor: colors.piste,
    padding: 10,
    marginHorizontal: -20,
    marginTop: -20,
  },
  pBandAlert: { backgroundColor: colors.alerte },
  pRow: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 8 },
  pRowTop: { borderBottomWidth: 1.5, borderColor: colors.encre },
  pTeam: {
    flex: 1,
    fontFamily: fonts.display,
    fontSize: 26,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  pSet: {
    fontFamily: fonts.display,
    fontSize: 44,
    lineHeight: 48,
    color: colors.piste,
    minWidth: 30,
    textAlign: 'center',
  },
  pLoser: { color: colors.grisTexte },
  mHead: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 4,
    borderColor: colors.encre,
  },
  mTitle: {
    fontFamily: fonts.display,
    fontSize: 72,
    lineHeight: 76,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  mCount: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    lineHeight: 18,
    color: colors.encre,
    textAlign: 'right',
    paddingBottom: 8,
    textTransform: 'uppercase',
  },
  mPad: { marginHorizontal: 20, marginTop: 12 },
  mHero: { padding: 20, gap: 6, borderBottomWidth: 1.5, borderColor: colors.encre },
  mHeroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
  },
  mKicker: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    color: colors.grisTexte,
    textTransform: 'uppercase',
    flexShrink: 1,
  },
  mLate: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    color: colors.blanc,
    backgroundColor: colors.alerte,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  mTeams: {
    fontFamily: fonts.display,
    fontSize: 38,
    lineHeight: 42,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  mCourtRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  mCourt: { fontFamily: fonts.display, fontSize: 88, lineHeight: 92, color: colors.piste },
  mActions: { padding: 20, gap: 10 },
  mSection: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    color: colors.grisTexte,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  mRow: {
    flexDirection: 'row',
    gap: 16,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  mTime: { width: 72 },
  mHour: { fontFamily: fonts.display, fontSize: 34, lineHeight: 38, color: colors.encre },
  mRowCourt: { fontFamily: fonts.display, fontSize: 22, color: colors.piste },
  mRowTeams: {
    fontFamily: fonts.display,
    fontSize: 20,
    lineHeight: 24,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  mTag: {
    alignSelf: 'flex-start',
    marginTop: 6,
    fontFamily: fonts.monoBold,
    fontSize: 11,
    color: colors.encre,
    borderWidth: 1.5,
    borderColor: colors.encre,
    paddingHorizontal: 8,
    paddingVertical: 4,
    textTransform: 'uppercase',
  },
  mTagAlert: { color: colors.blanc, backgroundColor: colors.alerte, borderColor: colors.alerte },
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
  tileLive: { backgroundColor: colors.piste },
  tileLate: { borderColor: colors.alerte, borderWidth: 4 },
  court: {
    fontFamily: fonts.monoBold,
    fontSize: 14,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  onDark: { color: colors.blanc },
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
