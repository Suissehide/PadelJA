import {
  Button,
  Choices,
  colors,
  Dialog,
  Ellipsis,
  ErrorText,
  Field,
  fonts,
  Header,
  Icon,
  IconButton,
  Kicker,
  Lock,
  LockOpen,
  Meta,
  rules,
  Star,
  TextLink,
  Title,
  TriangleAlert,
  touch,
  useToast,
  useToastError,
  X,
} from '@padelja/design-system'
import {
  checkSchedule,
  closureIntervals,
  commonSlots,
  type replan as Replan,
  replan,
  type ScheduleInput,
  schedule,
  unavailableIntervals,
} from '@padelja/scheduler'
import type { ScheduleView } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { CourtClosures } from '@/components/CourtClosures'
import {
  type Column,
  CourtLabel,
  DeskButton,
  desk,
  TableHead,
  TableRow,
  Tag,
} from '@/components/Desk'
import { ShareButton } from '@/components/ShareButton'
import { PageHeader, SwitchBar, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { localeTag, tr } from '@/lib/i18n'
import { useLive } from '@/lib/live'
import { printHtml } from '@/lib/print'
import { timetableHtml } from '@/lib/timetable'

type Placement = { courtId: string; start: number; locked: boolean }
const STEP = 15
const ROW = 22
const EVENT_COLORS = ['#0068ad', '#ae3200', '#1a4d2e', '#6b3fa0', '#7a5c00', '#00606b']
const COLUMNS: Column[] = [
  {
    get label() {
      return tr('planning.heure')
    },
    width: 136,
  },
  {
    get label() {
      return tr('ja.piste2')
    },
    width: 120,
  },
  {
    get label() {
      return tr('ja.paires')
    },
    flex: 1,
  },
  {
    get label() {
      return tr('ja.score')
    },
    width: 200,
  },
  {
    get label() {
      return tr('ja.statut')
    },
    width: 150,
  },
]
/** Match tranché : sa piste est libre. */
const OVER = new Set(['FINISHED', 'WALKOVER', 'NOT_PLAYED'])
const DONE = new Set(['FINISHED', 'WALKOVER', 'NOT_PLAYED', 'IN_PROGRESS', 'CALLED'])

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return (h ?? 0) * 60 + (m ?? 0)
}
const clock = (min: number) =>
  `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
const dayCount = (a: string, b: string) =>
  Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000) + 1

/** Planning toutes épreuves : calcul hors ligne, grille pistes × heures, déplacement contrôlé, verrous (id = tournoi). */
export default function PlanningScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { width } = useWindowDimensions()
  const [view, setView] = useState<ScheduleView | null>(null)
  const [plan, setPlan] = useState<Map<string, Placement>>(new Map())
  const [only, setOnly] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const [dayIndex, setDayIndex] = useState(0)
  const [target, setTarget] = useState({ courtId: '', time: '' })
  const [, setError] = useToastError()
  const desktop = useDesktop()
  const toast = useToast()
  /** Pistes fermées pendant la journée (pluie, panne d'éclairage). */
  const [closed, setClosed] = useState<{ courtId: string; from: number; to: number }[]>([])
  const [closure, setClosure] = useState({ courtId: '', minutes: '60' })
  const [preview, setPreview] = useState<(ReturnType<typeof Replan> & { reason: string }) | null>(
    null,
  )
  const [tab, setTab] = useState<'list' | 'grid'>('list')
  const [toolsOpen, setToolsOpen] = useState(false)
  const [closeOpen, setCloseOpen] = useState(false)
  const [closuresOpen, setClosuresOpen] = useState(false)

  // Origine des minutes : minuit (heure locale) du premier jour
  const origin = view ? new Date(`${view.startsOn}T00:00:00`).getTime() : 0
  const toIso = (min: number) => new Date(origin + min * 60_000).toISOString()

  // Convocations envoyées sans réponse et refus (PJA-120), rafraîchis à chaque réponse d'un joueur
  const [answers, setAnswers] = useState({ waiting: 0, declined: 0 })
  const loadAnswers = useCallback(async () => {
    const res = await api.GET('/tournaments/{tournamentId}/convocations', {
      params: { path: { tournamentId: id } },
    })
    const teams = res.data?.teams ?? []
    setAnswers({
      waiting: teams.filter((t) => t.status === 'SENT' || t.status === 'READ').length,
      declined: teams.filter((t) => t.status === 'DECLINED').length,
    })
  }, [id])
  useEffect(() => {
    loadAnswers()
  }, [loadAnswers])
  useLive(id, 'ja', loadAnswers)

  const load = useCallback(async () => {
    const res = await api.GET('/tournaments/{tournamentId}/schedule', {
      params: { path: { tournamentId: id } },
    })
    if (!res.data) return setError(errorMessage(res.error))
    const v = res.data
    const o = new Date(`${v.startsOn}T00:00:00`).getTime()
    setView(v)
    setPlan(
      new Map(
        v.matches.flatMap((m) =>
          m.courtId && m.scheduledAt
            ? [
                [
                  m.id,
                  {
                    courtId: m.courtId,
                    start: Math.round((Date.parse(m.scheduledAt) - o) / 60_000),
                    locked: m.locked,
                  },
                ],
              ]
            : [],
        ),
      ),
    )
  }, [id])
  useEffect(() => {
    load()
  }, [load])

  const input = useMemo<ScheduleInput | null>(() => {
    if (!view) return null
    const days = Array.from({ length: dayCount(view.startsOn, view.endsOn) }, (_, d) => ({
      from: d * 1440 + toMin(view.dayStartsAt),
      to: d * 1440 + toMin(view.dayEndsAt),
    }))
    const kept = view.matches.filter((m) => !DONE.has(m.status) || plan.has(m.id))
    const keptIds = new Set(kept.map((m) => m.id))
    return {
      days,
      courts: view.courts.map((c) => ({
        id: c.id,
        central: c.central,
        unavailable: [...closureIntervals(view.courtClosures, view.startsOn), ...closed]
          .filter((x) => x.courtId === c.id)
          .map(({ from, to }) => ({ from, to })),
      })),
      matches: kept.map((m) => {
        const p = plan.get(m.id)
        const fixed = p && (p.locked || DONE.has(m.status))
        return {
          id: m.id,
          teams: [m.teamAId, m.teamBId].filter((t): t is string => !!t),
          durationMin: m.durationMin,
          restMin: m.restMin,
          // Un match déjà terminé sans créneau ne bloque plus rien
          after: m.after.filter((a) => keptIds.has(a)),
          final: m.final,
          ...(fixed && p ? { locked: { courtId: p.courtId, start: p.start } } : {}),
        }
      }),
      // Disponibilités structurées des paires (PJA-118)
      teamUnavailable: Object.fromEntries(
        Object.entries(view.availability ?? {}).map(([team, a]) => [
          team,
          unavailableIntervals(a, view.startsOn, days.length),
        ]),
      ),
    }
  }, [view, plan, closed])

  const dates = view
    ? Array.from({ length: dayCount(view.startsOn, view.endsOn) }, (_, i) => {
        const d = new Date(`${view.startsOn}T12:00:00Z`)
        d.setUTCDate(d.getUTCDate() + i)
        return d.toISOString().slice(0, 10)
      })
    : []

  const placements = [...plan].map(([matchId, p]) => ({
    matchId,
    courtId: p.courtId,
    start: p.start,
  }))
  const alerts = input ? checkSchedule(input, placements) : []
  const alertsBy = new Map<string, string[]>()
  for (const a of alerts)
    alertsBy.set(a.matchId, [...(alertsBy.get(a.matchId) ?? []), tr.label(a.message)])

  /** Calcul complet (créneaux verrouillés gardés) : montré en aperçu, comme une replanification. */
  function compute() {
    if (!input) return
    const out = schedule(input)
    const next = new Map(out.slots.map((sl) => [sl.matchId, sl]))
    const moves = input.matches.flatMap((m) => {
      const from = plan.get(m.id)
      const to = next.get(m.id)
      if (from && to && from.courtId === to.courtId && from.start === to.start) return []
      if (!from && !to) return []
      return [
        {
          matchId: m.id,
          from: from ? { courtId: from.courtId, start: from.start } : null,
          to: to ? { courtId: to.courtId, start: to.start } : null,
        },
      ]
    })
    const teams = [
      ...new Set(
        moves.flatMap((mv) => input.matches.find((m) => m.id === mv.matchId)?.teams ?? []),
      ),
    ]
    setPreview({
      ...out,
      moves,
      teams,
      reason: plan.size ? tr('planning.recalculComplet') : tr('planning.premierCalcul'),
    } as ReturnType<typeof Replan> & { reason: string })
  }

  /** Re-convocation par e-mail des paires dont l'horaire change. */
  async function reconvoke(teams: string[]) {
    if (!teams.length) return
    const res = await api.POST('/tournaments/{tournamentId}/convocations', {
      params: { path: { tournamentId: id } },
      body: { teamIds: teams, channel: 'EMAIL' },
    })
    if (!res.data) setError(errorMessage(res.error))
  }

  /** Déplacement d'un match : verrouillé à sa nouvelle place, enregistré, ses paires re-convoquées. */
  async function moveTo(courtId: string, start: number) {
    if (!selected) return
    const m = byMatchId(selected)
    const next = new Map(plan).set(selected, { courtId, start, locked: true })
    setPlan(next)
    if (await save(next, tr('planning.deplacementManuel')))
      await reconvoke([m?.teamAId, m?.teamBId].filter((x): x is string => !!x))
  }

  async function toggleLock(matchId: string) {
    const p = plan.get(matchId)
    if (!p) return
    const next = new Map(plan).set(matchId, { ...p, locked: !p.locked })
    setPlan(next)
    await save(next)
  }

  const byMatchId = (mid: string) => view?.matches.find((m) => m.id === mid)

  const nowMin = () => Math.round((Date.now() - origin) / 60_000)

  /** Recalcul depuis maintenant : matchs lancés, verrouillés ou convoqués dans moins de 30 min figés. */
  function previewReplan(reason: string, closedList = closed) {
    if (!view || !input) return
    const byId = new Map(view.matches.map((m) => [m.id, m]))
    const minuteOf = (iso: string) => Math.round((Date.parse(iso) - origin) / 60_000)
    const current = [...plan].map(([matchId, p]) => {
      const m = byId.get(matchId)
      return {
        matchId,
        courtId: p.courtId,
        start: p.start,
        locked: p.locked,
        ...(m?.startedAt ? { startedAt: minuteOf(m.startedAt) } : {}),
        // Terminé, W.O. ou non disputé : la piste est libre et le match n'est pas reprogrammé
        ...(m && OVER.has(m.status)
          ? { done: true, ...(m.finishedAt ? { finishedAt: minuteOf(m.finishedAt) } : {}) }
          : {}),
      }
    })
    // Le moteur repart des créneaux actuels : seuls les verrous du JAP et les matchs commencés restent figés
    const free = {
      ...input,
      courts: input.courts.map((c) => ({
        ...c,
        unavailable: [...closureIntervals(view.courtClosures, view.startsOn), ...closedList]
          .filter((x) => x.courtId === c.id)
          .map(({ from, to }) => ({ from, to })),
      })),
      matches: input.matches.map(({ locked: _, ...m }) => m),
    }
    setPreview({ ...replan(free, current, nowMin()), reason })
  }

  function closeCourt() {
    if (!closure.courtId || !input) return
    const from = nowMin()
    const dayEnd = input.days.find((d) => from < d.to)?.to ?? from + 60
    const minutes = closure.minutes === 'rest' ? dayEnd - from : Number(closure.minutes)
    if (!minutes) return
    const name = view?.courts.find((c) => c.id === closure.courtId)?.name ?? ''
    const list = [...closed, { courtId: closure.courtId, from, to: from + minutes }]
    setClosed(list)
    setCloseOpen(false)
    previewReplan(
      tr('planning.pisteFermee', {
        name,
        min: closure.minutes === 'rest' ? tr('planning.jusquSoir') : `${minutes} min`,
      }),
      list,
    )
  }

  async function applyPreview() {
    if (!preview) return
    const next = new Map(
      preview.slots.map((sl) => [
        sl.matchId,
        { courtId: sl.courtId, start: sl.start, locked: plan.get(sl.matchId)?.locked ?? false },
      ]),
    )
    setPlan(next)
    const ok = await save(next, preview.reason)
    // Re-convocation par e-mail des seules paires dont l'horaire change
    if (ok) await reconvoke(preview.teams)
    setPreview(null)
  }

  async function save(current = plan, reason?: string) {
    if (!view) return
    const res = await api.PUT('/tournaments/{tournamentId}/schedule', {
      params: { path: { tournamentId: id } },
      body: {
        ...(reason ? { reason } : {}),
        slots: view.matches.map((m) => {
          const p = current.get(m.id)
          return {
            matchId: m.id,
            courtId: p?.courtId ?? null,
            scheduledAt: p ? toIso(p.start) : null,
            locked: p?.locked ?? false,
          }
        }),
      },
    })
    if (!res.data) {
      setError(errorMessage(res.error))
      return false
    }
    toast.success(
      reason ? tr('planning.planningEnregistre', { reason }) : tr('planning.planningEnregistre2'),
    )
    return true
  }

  if (!view || !input) return <SafeAreaView style={styles.page}></SafeAreaView>

  const day = input.days[dayIndex] ?? { from: 0, to: 0 }
  const byMatch = new Map(view.matches.map((m) => [m.id, m]))
  const eventColor = new Map(
    [...new Set(view.matches.map((m) => m.eventId))].map((e, i) => [
      e,
      EVENT_COLORS[i % EVENT_COLORS.length] as string,
    ]),
  )
  const end = (ids: string[]) => {
    const ends = ids.flatMap((mid) => {
      const p = plan.get(mid)
      const m = byMatch.get(mid)
      return p && m ? [p.start + m.durationMin] : []
    })
    return ends.length ? clock(Math.max(...ends) % 1440) : '—'
  }
  const events = [...new Set(view.matches.map((m) => m.eventLabel))]
  const dayMatches = [...plan]
    .filter(([, p]) => p.start >= day.from && p.start < day.to)
    .sort((a, b) => a[1].start - b[1].start)
  const sel = selected ? byMatch.get(selected) : null
  const wide = width >= 768
  const rows = Array.from({ length: (day.to - day.from) / STEP }, (_, i) => day.from + i * STEP)

  const block = (matchId: string) => {
    const m = byMatch.get(matchId)
    const p = plan.get(matchId)
    if (!m || !p) return null
    const bad = alertsBy.has(matchId)
    return (
      <Pressable
        key={matchId}
        onPress={() => setSelected(matchId === selected ? null : matchId)}
        style={[
          styles.block,
          { backgroundColor: eventColor.get(m.eventId) },
          wide && {
            position: 'absolute',
            top: ((p.start - day.from) / STEP) * ROW,
            height: (m.durationMin / STEP) * ROW - 2,
            left: 2,
            right: 2,
          },
          bad && styles.blockBad,
          selected === matchId && styles.blockSelected,
        ]}
      >
        <Text style={styles.blockText} numberOfLines={wide ? 3 : 2}>
          {p.locked ? <Icon icon={Lock} size={11} color={colors.blanc} /> : null}
          {p.locked ? ' ' : ''}
          {clock(p.start % 1440)} · {tr.label(m.eventLabel)} · {tr.label(m.label)}
        </Text>
        <Text style={styles.blockText} numberOfLines={1}>
          {m.teamA ?? '?'} × {m.teamB ?? '?'}
        </Text>
      </Pressable>
    )
  }

  const status = (m: ScheduleView['matches'][number], start: number) => {
    if (m.status === 'IN_PROGRESS') return <Tag label={tr('ja.jeu')} tone="live" />
    if (m.status === 'CALLED') return <Tag label={tr('planning.appele')} tone="called" />
    if (m.status === 'FINISHED' || m.status === 'WALKOVER' || m.status === 'NOT_PLAYED')
      return (
        <Tag label={m.status === 'FINISHED' ? tr('ja.termine') : tr('ja.forfait')} tone="done" />
      )
    if (plan.get(m.id)?.locked)
      return (
        <View style={styles.lockedTag}>
          <Icon icon={Lock} size={13} />
          <Tag label={clock(start % 1440)} tone="plain" />
        </View>
      )
    const lateMin = m.scheduledAt
      ? Math.floor((Date.now() - Date.parse(m.scheduledAt)) / 60_000)
      : 0
    const sameDay = new Date().toDateString() === new Date(view.startsOn).toDateString()
    if (!sameDay) return <Tag label={clock(start % 1440)} tone="ok" />
    return lateMin > 0 ? (
      <Tag label={`+${lateMin} min`} tone="late" />
    ) : (
      <Tag label={tr('planning.heure2')} tone="ok" />
    )
  }

  const unscheduled = view.matches.filter((m) => !plan.has(m.id) && !DONE.has(m.status)).length
  const shown = dayMatches.filter(([mid]) => !only || byMatch.get(mid)?.eventLabel === only)

  /** Onglets, filtre d'épreuve, puis les actions du jour J ; le reste est dans « ··· ». */
  const bars = (
    <>
      <View style={[styles.bar, styles.barWhite, !desktop && styles.barPhone]}>
        <SwitchBar
          options={[
            {
              value: 'list' as const,
              label: desktop ? tr('public.tab.schedule') : tr('planning.liste'),
            },
            { value: 'grid' as const, label: tr('planning.grille') },
          ]}
          value={tab}
          onChange={setTab}
        />
        {events.length > 1 ? (
          <SwitchBar
            options={[
              { value: '', label: tr('ja.toutes') },
              ...events.map((e) => ({ value: e, label: tr.label(e) })),
            ]}
            value={only}
            onChange={setOnly}
          />
        ) : null}
        {input.days.length > 1 ? (
          <Choices
            options={dates.map((d, i) => ({
              value: String(i),
              label: new Date(`${d}T12:00:00`).toLocaleDateString(localeTag(), {
                weekday: 'short',
                day: 'numeric',
                month: '2-digit',
              }),
            }))}
            value={String(dayIndex)}
            onChange={(v) => setDayIndex(Number(v))}
          />
        ) : null}
        <View style={styles.grow} />
        {plan.size ? (
          <>
            <Button
              label={tr('ja.replanifier')}
              accessibilityHint={tr('planning.replanifieMatchsVenirPartir')}
              variant="contour"
              onPress={() => previewReplan(tr('ja.retard'))}
            />
            <Button
              label={tr('planning.fermerPiste')}
              variant="contour"
              onPress={() => setCloseOpen(true)}
            />
          </>
        ) : null}
        {tab === 'grid' || !plan.size ? (
          <Button
            label={plan.size ? tr('planning.recalculerTout') : tr('planning.calculerPlanning')}
            variant={plan.size ? 'contour' : 'noir'}
            onPress={compute}
          />
        ) : null}
        <IconButton
          icon={Ellipsis}
          label={tr('planning.outilsPlanning')}
          size={38}
          onPress={() => setToolsOpen(true)}
        />
      </View>
      {answers.declined || alerts.length || unscheduled ? (
        <View style={[styles.alerts, !desktop && styles.alertsPhone]} accessibilityRole="alert">
          {answers.declined ? (
            <AlertItem
              title={tr('planning.refusConvocation', { declined: answers.declined })}
              detail={tr.n('planning.matchReprogrammer', answers.declined)}
              action={tr('planning.voirConvocations')}
              onPress={() => router.push({ pathname: '/convocations/[id]', params: { id } })}
            />
          ) : null}
          {alerts.length || unscheduled ? (
            <AlertItem
              title={[
                alerts.length ? tr.n('planning.alerte', alerts.length) : null,
                unscheduled ? tr.n('planning.matchSansCreneau', unscheduled) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
              detail={[...new Set(alerts.map((a) => tr.label(a.message)))].slice(0, 2).join(' · ')}
              action={tab === 'grid' ? undefined : tr('planning.voirDansGrille')}
              onPress={() => setTab('grid')}
            />
          ) : null}
        </View>
      ) : null}
    </>
  )

  /** Ordre de jeu : une ligne par match du jour, un clic ouvre le déplacement. */
  const list = desktop ? (
    <>
      <TableHead columns={COLUMNS} />
      {shown.map(([mid, p]) => {
        const m = byMatch.get(mid)
        if (!m) return null
        const live = m.status === 'IN_PROGRESS'
        const court = view.courts.find((c) => c.id === p.courtId)?.name ?? '—'
        return (
          <TableRow key={mid} columns={COLUMNS} live={live} onPress={() => setSelected(mid)}>
            <Text style={[desk.big, live && desk.onLive]}>{clock(p.start % 1440)}</Text>
            <CourtLabel name={court} live={live} />
            <View>
              <Text style={[desk.pair, live && desk.onLive]} numberOfLines={1}>
                {m.teamA ?? tr('ja.definir')} × {m.teamB ?? tr('ja.definir')}
              </Text>
              <Text style={[desk.small, live && desk.onLive]}>
                {tr.label(m.eventLabel)} · {tr.label(m.label)}
              </Text>
            </View>
            <Text style={[desk.score, live && desk.onLive]}>
              {m.score?.map((g) => `${g.a}-${g.b}`).join(' ') ?? ''}
            </Text>
            {status(m, p.start)}
          </TableRow>
        )
      })}
    </>
  ) : (
    <View>
      {shown.map(([mid, p]) => {
        const m = byMatch.get(mid)
        if (!m) return null
        const live = m.status === 'IN_PROGRESS'
        return (
          <Pressable
            key={mid}
            accessibilityRole="button"
            onPress={() => setSelected(mid)}
            style={[styles.mRow, live && styles.mRowLive]}
          >
            <Text style={[styles.mTime, live && styles.onLive]}>{clock(p.start % 1440)}</Text>
            <View style={styles.grow}>
              <Text style={[styles.mTeams, live && styles.onLive]} numberOfLines={2}>
                {m.teamA ?? tr('ja.definir')} × {m.teamB ?? tr('ja.definir')}
              </Text>
              <Text style={[styles.meta, live && styles.onLive]}>
                {tr.label(view.courts.find((c) => c.id === p.courtId)?.name ?? '—')} ·{' '}
                {tr.label(m.eventLabel)} · {tr.label(m.label)}
              </Text>
            </View>
            {live ? null : status(m, p.start)}
          </Pressable>
        )
      })}
    </View>
  )

  /** Grille pistes × heures : un clic sur un match le sélectionne, un clic sur une case l'y déplace. */
  const grid = (
    <ScrollView horizontal contentContainerStyle={styles.gridPad}>
      <View style={styles.grid}>
        <View style={styles.hours}>
          <Text style={styles.courtName}> </Text>
          {rows.map((t) => (
            <Text key={t} style={styles.hour}>
              {t % 60 === 0 ? clock(t % 1440) : ''}
            </Text>
          ))}
        </View>
        {view.courts.map((c) => (
          <View key={c.id} style={styles.column}>
            <Text style={styles.courtName}>
              {tr.label(c.name)}
              {c.central ? ' ' : ''}
              {c.central ? <Icon icon={Star} size={12} fill={colors.encre} /> : null}
            </Text>
            <View>
              {rows.map((t) => (
                <Pressable
                  key={t}
                  accessibilityLabel={`${c.name} ${clock(t % 1440)}`}
                  disabled={!selected}
                  onPress={() => moveTo(c.id, t)}
                  style={({ hovered }) => [
                    styles.cell,
                    t % 60 === 0 && styles.cellHour,
                    selected && hovered && styles.cellTarget,
                  ]}
                />
              ))}
              {dayMatches
                .filter(
                  ([mid, p]) =>
                    p.courtId === c.id && (!only || byMatch.get(mid)?.eventLabel === only),
                )
                .map(([mid]) => block(mid))}
            </View>
          </View>
        ))}
      </View>
    </ScrollView>
  )

  /** Panneau du match sélectionné : créneaux communs, alertes, piste et heure, verrou. */
  const panel = sel ? (
    <View style={styles.side}>
      <View style={styles.between}>
        <Text style={styles.sideKicker}>{tr('planning.matchSelectionne')}</Text>
        <IconButton
          icon={X}
          label={tr('common.close')}
          size={30}
          onPress={() => setSelected(null)}
        />
      </View>
      <Text style={styles.sideTitle}>
        {sel.teamA ?? '?'}
        {'\n'}
        {sel.teamB ?? '?'}
      </Text>
      <Meta>
        {tr.label(sel.eventLabel)} · {tr.label(sel.label)}
        {plan.get(sel.id)
          ? tr('planning.prevuSur', {
              start: clock((plan.get(sel.id)?.start ?? 0) % 1440),
              name: tr.label(
                view.courts.find((c) => c.id === plan.get(sel.id)?.courtId)?.name ?? '—',
              ),
            })
          : tr('planning.sansCreneau')}
      </Meta>
      {(alertsBy.get(sel.id) ?? []).map((a) => (
        <ErrorText key={a}>{a}</ErrorText>
      ))}
      {(() => {
        const at = plan.get(sel.id)?.start
        const d = new Date(`${view.startsOn}T12:00:00Z`)
        d.setUTCDate(d.getUTCDate() + (at === undefined ? dayIndex : Math.floor(at / 1440)))
        const date = d.toISOString().slice(0, 10)
        const av = view.availability ?? {}
        const common = commonSlots(
          (sel.teamAId && av[sel.teamAId]) || null,
          (sel.teamBId && av[sel.teamBId]) || null,
          date,
        )
        return common ? (
          <Text style={styles.label}>
            {tr('planning.creneauxCommuns', {
              slots: common.length ? common.join(', ') : tr('planning.aucunCreneau'),
            })}
          </Text>
        ) : null
      })()}
      {tab === 'grid' ? <Meta>{tr('planning.toucheCaseGrillePour')}</Meta> : null}
      <Choices
        options={view.courts.map((c) => ({ value: c.id, label: c.name }))}
        value={target.courtId || plan.get(sel.id)?.courtId || null}
        onChange={(courtId) => setTarget({ ...target, courtId })}
      />
      <Field
        label={tr('planning.heure')}
        placeholder="14:30"
        value={target.time}
        onChangeText={(time) => setTarget({ ...target, time })}
      />
      <Button
        label={tr('planning.deplacerReConvoquer')}
        onPress={() => {
          const courtId = target.courtId || plan.get(sel.id)?.courtId
          if (courtId && /^\d{1,2}:\d{2}$/.test(target.time))
            moveTo(courtId, day.from - (day.from % 1440) + toMin(target.time))
          else setError(tr('planning.choisisPisteHeureEx'))
        }}
      />
      {plan.has(sel.id) ? (
        <Button
          label={
            plan.get(sel.id)?.locked
              ? tr('planning.deverrouiller')
              : tr('planning.verrouillerCeCreneau')
          }
          icon={plan.get(sel.id)?.locked ? LockOpen : Lock}
          variant="discret"
          onPress={() => toggleLock(sel.id)}
        />
      ) : null}
      <Meta>{tr('planning.creneauVerrouilleNeBouge')}</Meta>
    </View>
  ) : null

  const court = (cid?: string) => tr.label(view.courts.find((c) => c.id === cid)?.name ?? '—')
  const dialogs = (
    <>
      <Dialog
        open={!!preview}
        title={preview?.reason ?? tr('planning.apercu')}
        onClose={() => setPreview(null)}
        width={760}
        footnote={
          preview
            ? `${tr.n('planning.matchDeplace', preview.moves.length)} · ${tr.n('planning.paireReConvoquer', preview.teams.length)}`
            : undefined
        }
        actions={
          <>
            <Button
              label={tr('common.cancel')}
              variant="contour"
              onPress={() => setPreview(null)}
            />
            <Button
              label={tr('planning.validerReConvoquer')}
              onPress={applyPreview}
              disabled={!preview?.moves.length}
            />
          </>
        }
      >
        <Meta>{tr('planning.matchsLancesVerrouillesOu')}</Meta>
        {preview && !preview.moves.length ? (
          <Text style={styles.label}>{tr('planning.rienNeBouge')}</Text>
        ) : null}
        {preview?.moves.map((mv) => {
          const m = byMatch.get(mv.matchId)
          return (
            <View key={mv.matchId} style={styles.move}>
              <View style={styles.grow}>
                <Text style={styles.moveTeams} numberOfLines={1}>
                  {m?.teamA ?? '?'} × {m?.teamB ?? '?'}
                </Text>
                <Text style={styles.meta}>
                  {tr.label(m?.eventLabel)} · {tr.label(m?.label)}
                </Text>
              </View>
              <Text style={styles.meta}>
                {mv.from ? `${clock(mv.from.start % 1440)} ${court(mv.from.courtId)}` : '—'}
              </Text>
              <Text style={styles.label}>→</Text>
              <Text style={styles.moveTo}>
                {mv.to
                  ? `${clock(mv.to.start % 1440)} ${court(mv.to.courtId)}`
                  : tr('planning.sansCreneau2')}
              </Text>
            </View>
          )
        })}
        {preview?.violations.length ? (
          <ErrorText>
            {tr('planning.matchSansCreneauApres', { n: preview.violations.length })}
          </ErrorText>
        ) : null}
      </Dialog>

      <Dialog
        open={closeOpen}
        title={tr('planning.fermerPiste2')}
        onClose={() => setCloseOpen(false)}
        width={560}
        actions={
          <>
            <Button
              label={tr('common.cancel')}
              variant="contour"
              onPress={() => setCloseOpen(false)}
            />
            <Button
              label={tr('planning.voirApercu')}
              arrow
              onPress={closeCourt}
              disabled={!closure.courtId}
            />
          </>
        }
      >
        <Meta>{tr('planning.pluiePanneEclairageMatchs')}</Meta>
        <Text style={styles.sideKicker}>{tr('planning.piste')}</Text>
        <Choices
          options={view.courts.map((c) => ({ value: c.id, label: c.name }))}
          value={closure.courtId || null}
          onChange={(courtId) => setClosure({ ...closure, courtId })}
        />
        <Text style={styles.sideKicker}>{tr('planning.pendant')}</Text>
        <Choices
          options={[
            { value: '30', label: '30 min' },
            { value: '60', label: '1 h' },
            { value: '120', label: '2 h' },
            { value: 'rest', label: tr('planning.resteJournee') },
          ]}
          value={closure.minutes}
          onChange={(minutes) => setClosure({ ...closure, minutes })}
        />
      </Dialog>

      <Dialog
        open={toolsOpen}
        title={tr('planning.outilsPlanning')}
        onClose={() => setToolsOpen(false)}
      >
        <ShareButton tournamentId={id} kind="schedule" label={tr('planning.partagerOrdreJeu')} />
        {[
          {
            label: tr('planning.programmationJourPdf'),
            onPress: () => printHtml(timetableHtml(view, plan, dayIndex, dates[dayIndex] ?? '')),
          },
          {
            label: tr('planning.indisponibilitesPrevuesPistes'),
            onPress: () => setClosuresOpen(true),
          },
          {
            label: tr('planning.dureesReellesMatchs'),
            onPress: () => router.push({ pathname: '/durees/[id]', params: { id } }),
          },
          {
            label: tr('planning.ballesBoitesOuvertesCout'),
            onPress: () => router.push({ pathname: '/balles/[id]', params: { id } }),
          },
          {
            label: tr('planning.photosMatchs'),
            onPress: () => router.push({ pathname: '/photos/[id]', params: { id } }),
          },
        ].map((x) => (
          <Button
            key={x.label}
            label={x.label}
            variant="contour"
            onPress={() => {
              setToolsOpen(false)
              x.onPress()
            }}
          />
        ))}
        {view.durations
          .filter((d) => d.realMin !== null)
          .map((d) => (
            <Text key={d.format} style={styles.meta}>
              {tr('planning.minReellesMoyennePour', {
                format: d.format,
                realMin: d.realMin,
                defaultMin: d.defaultMin,
                suffix: d.applied ? tr('planning.utiliseePourSuite') : '',
              })}
            </Text>
          ))}
      </Dialog>

      <Dialog
        open={closuresOpen}
        title={tr('planning.indisponibilitesPrevues')}
        onClose={() => setClosuresOpen(false)}
        width={760}
      >
        <CourtClosures tournamentId={id} view={view} days={dates} onSaved={(v) => setView(v)} />
      </Dialog>

      {!desktop || tab === 'list' ? (
        <Dialog
          open={!!sel}
          title={tr('planning.deplacerMatch')}
          onClose={() => setSelected(null)}
          width={480}
        >
          {panel}
        </Dialog>
      ) : null}
    </>
  )

  const kicker = tr('planning.pistesFinEstimee', {
    n: view.courts.length,
    time: end([...plan.keys()]),
    unanswered: answers.waiting ? tr.n('planning.convocationSansReponse', answers.waiting) : '',
  })

  if (desktop)
    return (
      <View style={styles.page}>
        <PageHeader kicker={kicker} title={tr('ja.planning')}>
          <DeskButton
            label={tr('planning.appelerSuivant')}
            tone="piste"
            onPress={() => router.push({ pathname: '/terrains/[id]', params: { id } })}
          />
        </PageHeader>
        {bars}
        {tab === 'list' ? (
          <ScrollView style={styles.grow}>{list}</ScrollView>
        ) : (
          <View style={styles.gridRow}>
            <View style={styles.grow}>{grid}</View>
            {panel ? <ScrollView style={styles.sideCol}>{panel}</ScrollView> : null}
          </View>
        )}
        {dialogs}
      </View>
    )

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <Header>
          <Kicker>{kicker.toUpperCase()}</Kicker>
          <Title>{tr('ja.planning')}</Title>
        </Header>
        {bars}
        {tab === 'list' || !wide ? list : grid}
      </ScrollView>
      {dialogs}
    </SafeAreaView>
  )
}

/** Une alerte de la bande orange sous la barre : titre, détail, lien d'action. */
function AlertItem({
  title,
  detail,
  action,
  onPress,
}: {
  title: string
  detail?: string
  action?: string
  onPress?: () => void
}) {
  return (
    <View style={styles.alertItem}>
      <Icon icon={TriangleAlert} size={15} color={colors.alerte} />
      <Text style={styles.alertTitle}>{title}</Text>
      {detail ? <Text style={styles.meta}>{detail}</Text> : null}
      {action && onPress ? <TextLink label={action} tone="alerte" onPress={onPress} /> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  durations: { fontFamily: fonts.mono, fontSize: 13, color: colors.grisTexte },
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, width: '100%' },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    paddingHorizontal: 32,
    paddingVertical: 10,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
  },
  barWhite: { backgroundColor: colors.blanc, justifyContent: 'space-between' },
  barPhone: { paddingHorizontal: 0 },
  alerts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 28,
    rowGap: 6,
    paddingHorizontal: 32,
    paddingVertical: 8,
    borderBottomWidth: rules.ligne,
    borderLeftWidth: 5,
    borderColor: colors.alerte,
    backgroundColor: colors.blanc,
  },
  alertsPhone: { paddingHorizontal: 12 },
  alertItem: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  alertTitle: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.alerte },
  gridRow: { flex: 1, flexDirection: 'row', minHeight: 0 },
  gridPad: { padding: 16 },
  sideCol: {
    width: 360,
    flexGrow: 0,
    borderLeftWidth: rules.ligne,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
  },
  side: { padding: 20, gap: 12 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sideKicker: {
    fontFamily: fonts.monoBold,
    fontSize: 11,
    letterSpacing: 0.6,
    color: colors.grisTexte,
  },
  sideTitle: {
    fontFamily: fonts.display,
    fontSize: 24,
    lineHeight: 28,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  lockedTag: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cellTarget: { backgroundColor: 'rgba(0,104,173,0.12)' },
  move: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
  },
  moveTeams: {
    fontFamily: fonts.display,
    fontSize: 16,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  moveTo: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.piste, minWidth: 120 },
  mRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
  },
  mRowLive: { backgroundColor: colors.piste },
  mTime: { fontFamily: fonts.display, fontSize: 22, width: 64, color: colors.encre },
  mTeams: {
    fontFamily: fonts.display,
    fontSize: 16,
    lineHeight: 19,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  onLive: { color: colors.blanc },
  inline: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  grow: { flex: 1 },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
  meta: { fontFamily: fonts.mono, fontSize: 12, color: colors.grisTexte },
  label: {
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  panel: {
    gap: 10,
    borderWidth: 2,
    borderColor: colors.encre,
    padding: 12,
    backgroundColor: colors.blanc,
  },
  grid: { flexDirection: 'row' },
  hours: { width: 52 },
  hour: { height: ROW, fontFamily: fonts.mono, fontSize: 11, color: colors.grisTexte },
  column: { width: 170, borderLeftWidth: 1, borderColor: colors.grisFond },
  courtName: {
    height: 28,
    fontFamily: fonts.monoBold,
    fontSize: 12,
    color: colors.encre,
    paddingHorizontal: 4,
  },
  cell: { height: ROW, borderTopWidth: 0.5, borderColor: colors.grisFond },
  cellHour: { borderTopWidth: 1, borderColor: colors.grisClair },
  block: { minHeight: touch, padding: 4, justifyContent: 'center' },
  blockBad: { borderWidth: 3, borderColor: colors.encre, borderStyle: 'dashed' },
  blockSelected: { borderWidth: 3, borderColor: colors.encre },
  blockText: { fontFamily: fonts.monoMedium, fontSize: 11, color: colors.blanc },
  preview: { gap: 6, borderTopWidth: rules.ligne, borderColor: colors.encre, paddingTop: 8 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
})
