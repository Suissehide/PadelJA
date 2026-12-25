import { colors, fonts } from '@padelja/design-system'
import type { Dashboard } from '@padelja/scheduler'
import type { pendingScoresSchema, ScheduleView } from '@padelja/shared'
import { type Href, router } from 'expo-router'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import type { z } from 'zod'
import { formatScore } from '@/components/ScoreEntry'
import { PageHeader } from '@/components/WebShell'
import { localeTag, tr } from '@/lib/i18n'

type Pending = z.infer<typeof pendingScoresSchema>[number]
type Match = ScheduleView['matches'][number]

const hhmm = (iso: string) =>
  new Date(iso).toLocaleTimeString(localeTag(), { hour: '2-digit', minute: '2-digit' })
const ago = (iso: string, now: number) => Math.max(0, Math.round((now - Date.parse(iso)) / 60_000))
const today = () =>
  new Date()
    .toLocaleDateString(localeTag(), { weekday: 'long', day: 'numeric', month: 'long' })
    .concat(` · ${hhmm(new Date().toISOString())}`)

/**
 * Tableau de bord bureau « En direct » (maquette Web 01) : chiffres du jour, pistes en temps réel,
 * liste « À faire » (scores à valider, paires appelées absentes, retard à annoncer).
 */
export function LiveBoard({
  tournamentId,
  view,
  d,
  pending,
  present,
  onAccept,
}: {
  tournamentId: string
  view: ScheduleView
  d: Dashboard
  pending: Pending[]
  /** Paires pointées aujourd'hui. */
  present: Set<string>
  onAccept: (p: Pending) => void
}) {
  const now = Date.now()
  const playing = view.matches.filter((m) => m.status === 'IN_PROGRESS')
  const go = (pathname: string) => router.push({ pathname, params: { id: tournamentId } } as Href)

  const absent = view.matches.filter(
    (m) => m.status === 'CALLED' && [m.teamAId, m.teamBId].some((t) => t && !present.has(t)),
  )
  const late = d.avgDelayMin >= 10
  const upcoming = view.matches.filter(
    (m) =>
      (m.status === 'PENDING' || m.status === 'READY') &&
      m.scheduledAt &&
      Date.parse(m.scheduledAt) > now,
  )
  const todo = pending.length + absent.length + (late && upcoming.length ? 1 : 0)

  return (
    <View style={styles.page}>
      <PageHeader kicker={today()} title={tr('ja.direct')}>
        <View style={styles.stats}>
          <Stat label={tr('ja.joues')} value={`${d.done}/${d.total}`} />
          <Stat label={tr('ja.jeu')} value={String(playing.length)} />
          <Stat
            label={tr('ja.finEst')}
            value={d.estimatedEnd ? hhmm(d.estimatedEnd) : '—'}
            alert={d.late}
          />
          {d.avgDelayMin > 0 ? (
            <Stat label={tr('ja.retard')} value={`+${d.avgDelayMin}`} filled />
          ) : null}
        </View>
      </PageHeader>
      <View style={styles.body}>
        <View style={styles.courtsCol}>
          <Text style={styles.bar}>{tr('liveBoard.pistes')}</Text>
          <ScrollView contentContainerStyle={styles.courts}>
            {view.courts.map((c) => (
              <Court
                key={c.id}
                name={c.name}
                matches={view.matches.filter((m) => m.courtId === c.id)}
                present={present}
                now={now}
                onLaunch={() => go('/terrains/[id]')}
                onRecall={() => go('/pointage/[id]')}
              />
            ))}
          </ScrollView>
        </View>
        <View style={styles.todoCol}>
          <Text style={styles.bar}>{tr('ja.faire2', { todo })}</Text>
          <ScrollView>
            {absent.map((m) => (
              <Todo
                key={`a-${m.id}`}
                kicker={tr('liveBoard.appeles', {
                  label: courtName(view, m),
                  scheduledAt: m.scheduledAt ? hhmm(m.scheduledAt) : '—',
                })}
                alert
                title={tr('liveBoard.pairesAbsentesPiste')}
                text={tr('liveBoard.texte', { teamA: m.teamA ?? '?', teamB: m.teamB ?? '?' })}
                action={tr('ja.rappeler')}
                onPress={() => go('/pointage/[id]')}
              />
            ))}
            {pending.map((p) => (
              <Todo
                key={`s-${p.matchId}`}
                kicker={p.dispute ? tr('liveBoard.scoreConteste') : tr('liveBoard.scoreValider')}
                alert={p.dispute}
                title={`${p.teamA} - ${p.teamB}`}
                text={tr('liveBoard.saisiParJoueurs', { score: formatScore(p.score) })}
                action={p.dispute ? tr('ja.voir') : tr('ja.valider')}
                onPress={() => (p.dispute ? go('/terrains/[id]') : onAccept(p))}
              />
            ))}
            {late && upcoming.length ? (
              <Todo
                kicker={tr('liveBoard.retardMin', { avgDelayMin: d.avgDelayMin })}
                alert
                title={tr('liveBoard.matchsDecaler', { n: upcoming.length })}
                text={tr('liveBoard.prochainsMatchsPartir', {
                  scheduledAt: hhmm(upcoming[0]?.scheduledAt ?? ''),
                })}
                action={tr('liveBoard.prevenir')}
                onPress={() => go('/convocations/[id]')}
              />
            ) : null}
            {todo === 0 ? <Text style={styles.empty}>{tr('ja.rienFairePourInstant')}</Text> : null}
          </ScrollView>
        </View>
      </View>
    </View>
  )
}

const courtName = (view: ScheduleView, m: Match) =>
  tr.label(view.courts.find((c) => c.id === m.courtId)?.name) || tr('liveBoard.piste')

export function Stat({
  label,
  value,
  alert,
  filled,
}: {
  label: string
  value: string
  alert?: boolean
  /** Case pleine : rouge (alerte) par défaut, bleue avec « piste ». */
  filled?: boolean | 'piste'
}) {
  return (
    <View
      style={[styles.stat, filled && styles.statFilled, filled === 'piste' && styles.statPiste]}
    >
      <Text style={[styles.statLabel, filled && styles.onDark]}>{label.toUpperCase()}</Text>
      <Text style={[styles.statValue, alert && styles.alertText, filled && styles.onDark]}>
        {value}
      </Text>
    </View>
  )
}

function Court({
  name,
  matches,
  present,
  now,
  onLaunch,
  onRecall,
}: {
  name: string
  matches: Match[]
  present: Set<string>
  now: number
  onLaunch: () => void
  onRecall: () => void
}) {
  const live = matches.find((m) => m.status === 'IN_PROGRESS')
  const called = matches.find((m) => m.status === 'CALLED')
  const next = matches
    .filter((m) => (m.status === 'PENDING' || m.status === 'READY') && m.scheduledAt)
    .sort((a, b) => (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? ''))[0]
  const short = name.replace(/^piste\s*/i, 'P').toUpperCase()
  const nameStyle = [styles.courtName, short.length > 3 && styles.courtNameLong]

  if (live)
    return (
      <View style={[styles.court, styles.courtLive]}>
        <View style={styles.courtTop}>
          <Text style={[nameStyle, styles.onDark]}>{short}</Text>
          <Text style={[styles.courtMeta, styles.onDark]}>
            {tr.label(live.eventLabel)} · {tr.label(live.label)}
          </Text>
        </View>
        <View style={styles.courtTeams}>
          <Text style={[styles.team, styles.onDark]}>{live.teamA}</Text>
          <Text style={[styles.team, styles.onDark]}>{live.teamB}</Text>
          {live.startedAt ? (
            <Text style={[styles.courtMeta, styles.onDark]}>
              {ago(live.startedAt, now) > 180
                ? tr('liveBoard.lance', { startedAt: hhmm(live.startedAt) })
                : tr('liveBoard.depuisMin', { now: ago(live.startedAt, now) })}
            </Text>
          ) : null}
        </View>
      </View>
    )
  if (called) {
    const missing = [called.teamAId, called.teamBId].some((t) => t && !present.has(t))
    return (
      <View style={styles.court}>
        <View style={styles.courtTop}>
          <Text style={[nameStyle, styles.piste]}>{short}</Text>
          <Text style={styles.tag}>{tr('ui.status.appele')}</Text>
        </View>
        <View style={styles.courtTeams}>
          {called.scheduledAt ? (
            <Text style={[styles.courtMeta, missing && styles.alertText]}>
              {tr('liveBoard.appeles2', {
                scheduledAt: hhmm(called.scheduledAt),
                court: missing ? tr('liveBoard.pasEncoreSurPiste') : '',
              })}
            </Text>
          ) : null}
          <Text style={styles.team}>
            {called.teamA} × {called.teamB}
          </Text>
          <View style={styles.actions}>
            <Action label={tr('liveBoard.lancerMatch')} filled onPress={onLaunch} />
            <Action label={tr('ja.rappeler')} onPress={onRecall} />
          </View>
        </View>
      </View>
    )
  }
  return (
    <View style={styles.court}>
      <View style={styles.courtTop}>
        <Text style={[nameStyle, styles.piste]}>{short}</Text>
        <Text style={styles.courtMeta}>{tr('ui.tv.free')}</Text>
      </View>
      <View style={styles.courtTeams}>
        {next ? (
          <>
            <Text style={styles.courtMeta}>
              {tr('liveBoard.prochain', {
                scheduledAt: next.scheduledAt ? hhmm(next.scheduledAt) : '',
              })}
            </Text>
            <Text style={styles.team}>
              {next.teamA ?? tr('ja.definir')} × {next.teamB ?? tr('ja.definir')}
            </Text>
            <View style={styles.actions}>
              <Action label={tr('liveBoard.lancerMatch')} filled onPress={onLaunch} />
            </View>
          </>
        ) : (
          <Text style={styles.courtMeta}>{tr('liveBoard.aucunMatchPrevu')}</Text>
        )}
      </View>
    </View>
  )
}

function Todo({
  kicker,
  title,
  text,
  action,
  alert,
  onPress,
}: {
  kicker: string
  title: string
  text: string
  action: string
  alert?: boolean
  onPress: () => void
}) {
  return (
    <View style={styles.todo}>
      <Text style={[styles.todoKicker, alert && styles.alertText]}>
        {alert ? '● ' : ''}
        {kicker.toUpperCase()}
      </Text>
      <Text style={styles.todoTitle}>{title}</Text>
      <View style={styles.todoRow}>
        <Text style={styles.todoText}>{text}</Text>
        <Action label={action} onPress={onPress} />
      </View>
    </View>
  )
}

function Action({
  label,
  filled,
  onPress,
}: {
  label: string
  filled?: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ hovered }) => [
        styles.action,
        filled && styles.actionFilled,
        hovered && (filled ? styles.actionFilledHover : styles.actionHover),
      ]}
    >
      <Text style={[styles.actionText, filled && styles.onDark]}>{label.toUpperCase()}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  stats: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    borderWidth: 1.5,
    borderColor: colors.encre,
  },
  stat: {
    paddingVertical: 14,
    paddingHorizontal: 18,
    gap: 4,
    borderRightWidth: 1.5,
    borderColor: colors.encre,
  },
  statFilled: { backgroundColor: colors.alerte, borderRightWidth: 0 },
  statPiste: { backgroundColor: colors.piste },
  statLabel: { fontFamily: fonts.monoBold, fontSize: 11, color: colors.grisTexte },
  statValue: { fontFamily: fonts.display, fontSize: 44, lineHeight: 48, color: colors.encre },
  body: { flex: 1, flexDirection: 'row' },
  courtsCol: { flex: 1, borderRightWidth: 1.5, borderColor: colors.encre },
  todoCol: { width: 440 },
  bar: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    color: colors.grisTexte,
    paddingHorizontal: 32,
    paddingVertical: 10,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  courts: { flexDirection: 'row', flexWrap: 'wrap' },
  court: {
    width: '50%',
    minHeight: 330,
    padding: 28,
    justifyContent: 'space-between',
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.encre,
    backgroundColor: colors.papier,
  },
  courtLive: { backgroundColor: colors.piste, borderColor: colors.papier },
  courtTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  courtName: { fontFamily: fonts.display, fontSize: 88, lineHeight: 88, color: colors.encre },
  courtNameLong: { fontSize: 56, lineHeight: 64 },
  courtMeta: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    color: colors.grisTexte,
    textTransform: 'uppercase',
  },
  courtTeams: { gap: 8 },
  team: {
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 34,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  piste: { color: colors.piste },
  tag: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    color: colors.blanc,
    backgroundColor: colors.encre,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  actions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  onDark: { color: colors.blanc },
  todo: { padding: 28, gap: 10, borderBottomWidth: 1.5, borderColor: colors.encre },
  todoKicker: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.grisTexte },
  todoTitle: {
    fontFamily: fonts.display,
    fontSize: 28,
    lineHeight: 32,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  todoRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  todoText: { flex: 1, fontFamily: fonts.mono, fontSize: 13, lineHeight: 19, color: colors.encre },
  action: {
    height: 52,
    paddingHorizontal: 20,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: colors.encre,
  },
  actionHover: { backgroundColor: colors.grisFond },
  actionFilled: { backgroundColor: colors.encre },
  actionFilledHover: { backgroundColor: colors.piste, borderColor: colors.piste },
  actionText: { fontFamily: fonts.display, fontSize: 22, color: colors.encre },
  alertText: { color: colors.alerte },
  empty: { fontFamily: fonts.mono, fontSize: 14, color: colors.grisTexte, padding: 28 },
})
