import {
  Button,
  Choices,
  colors,
  ErrorText,
  Field,
  fonts,
  Header,
  Kicker,
  Meta,
  rules,
  Title,
  touch,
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
import { useLive } from '@/lib/live'
import { printHtml } from '@/lib/print'
import { timetableHtml } from '@/lib/timetable'

type Placement = { courtId: string; start: number; locked: boolean }
const STEP = 15
const ROW = 22
const EVENT_COLORS = ['#0068ad', '#ae3200', '#1a4d2e', '#6b3fa0', '#7a5c00', '#00606b']
const COLUMNS: Column[] = [
  { label: 'Heure', width: 136 },
  { label: 'Piste', width: 120 },
  { label: 'Paires', flex: 1 },
  { label: 'Score', width: 200 },
  { label: 'Statut', width: 150 },
]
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
  const [error, setError] = useState<string | null>(null)
  const desktop = useDesktop()
  const [saved, setSaved] = useState(false)
  /** Pistes fermées pendant la journée (pluie, panne d'éclairage). */
  const [closed, setClosed] = useState<{ courtId: string; from: number; to: number }[]>([])
  const [closure, setClosure] = useState({ courtId: '', minutes: '60' })
  const [preview, setPreview] = useState<(ReturnType<typeof Replan> & { reason: string }) | null>(
    null,
  )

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
  for (const a of alerts) alertsBy.set(a.matchId, [...(alertsBy.get(a.matchId) ?? []), a.message])

  function compute() {
    if (!input) return
    const out = schedule(input)
    setPlan(
      new Map(
        out.slots.map((s) => [
          s.matchId,
          { courtId: s.courtId, start: s.start, locked: plan.get(s.matchId)?.locked ?? false },
        ]),
      ),
    )
    const missing = out.violations.filter((v) => v.kind === 'NO_SLOT').length
    setError(
      missing
        ? `${missing} match${missing > 1 ? 's' : ''} sans créneau : ajoute des pistes ou élargis les horaires`
        : null,
    )
    setSaved(false)
  }

  function moveTo(courtId: string, start: number) {
    if (!selected) return
    setPlan(new Map(plan).set(selected, { courtId, start, locked: true }))
    setSaved(false)
  }

  function toggleLock(matchId: string) {
    const p = plan.get(matchId)
    if (p) setPlan(new Map(plan).set(matchId, { ...p, locked: !p.locked }))
    setSaved(false)
  }

  const nowMin = () => Math.round((Date.now() - origin) / 60_000)

  /** Recalcul depuis maintenant : matchs lancés, verrouillés ou convoqués dans moins de 30 min figés. */
  function previewReplan(reason: string, closedList = closed) {
    if (!view || !input) return
    const started = new Map(view.matches.map((m) => [m.id, m.startedAt]))
    const current = [...plan].map(([matchId, p]) => {
      const st = started.get(matchId)
      return {
        matchId,
        courtId: p.courtId,
        start: p.start,
        locked: p.locked,
        ...(st ? { startedAt: Math.round((Date.parse(st) - origin) / 60_000) } : {}),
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
    const minutes = Number(closure.minutes)
    if (!closure.courtId || !minutes) return
    const from = nowMin()
    const name = view?.courts.find((c) => c.id === closure.courtId)?.name ?? ''
    const list = [...closed, { courtId: closure.courtId, from, to: from + minutes }]
    setClosed(list)
    previewReplan(`Piste ${name} fermée ${minutes} min`, list)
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
    if (ok && preview.teams.length) {
      const res = await api.POST('/tournaments/{tournamentId}/convocations', {
        params: { path: { tournamentId: id } },
        body: { teamIds: preview.teams, channel: 'EMAIL' },
      })
      if (!res.data) setError(errorMessage(res.error))
    }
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
    setSaved(true)
    return true
  }

  if (!view || !input)
    return (
      <SafeAreaView style={styles.page}>
        {error ? <ErrorText>{error}</ErrorText> : null}
      </SafeAreaView>
    )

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
          {p.locked ? '🔒 ' : ''}
          {clock(p.start % 1440)} · {m.eventLabel} · {m.label}
        </Text>
        <Text style={styles.blockText} numberOfLines={1}>
          {m.teamA ?? '?'} × {m.teamB ?? '?'}
        </Text>
      </Pressable>
    )
  }

  const tools = (
    <>
      <View style={styles.inline}>
        <View style={styles.grow}>
          <Button label="Calculer le planning" onPress={compute} />
        </View>
        <View style={styles.grow}>
          <Button
            label={saved ? 'Enregistré' : 'Enregistrer'}
            variant="bleu"
            onPress={() => save()}
          />
        </View>
      </View>
      <View style={styles.panel}>
        <Text style={styles.label}>En direct</Text>
        <ShareButton tournamentId={id} kind="schedule" label="Partager l’ordre de jeu" />
        {view.durations
          .filter((d) => d.realMin !== null)
          .map((d) => (
            <Text key={d.format} style={styles.durations}>
              {d.format} : {d.realMin} min réelles en moyenne ({d.samples} match
              {d.samples > 1 ? 's' : ''}) pour {d.defaultMin} prévues
              {d.applied ? ' · utilisée pour la suite du planning' : ''}
            </Text>
          ))}
        <Button
          label="Durées réelles et heures des matchs"
          variant="discret"
          onPress={() => router.push({ pathname: '/durees/[id]', params: { id } })}
        />
        <Button
          label="Balles : boîtes ouvertes et coût"
          variant="discret"
          onPress={() => router.push({ pathname: '/balles/[id]', params: { id } })}
        />
        <Button
          label="Photos des matchs"
          variant="discret"
          onPress={() => router.push({ pathname: '/photos/[id]', params: { id } })}
        />
        <Button
          label="Replanifier depuis maintenant"
          variant="contour"
          onPress={() => previewReplan('Retard')}
        />
        <Choices
          options={view.courts.map((c) => ({ value: c.id, label: c.name }))}
          value={closure.courtId || null}
          onChange={(courtId) => setClosure({ ...closure, courtId })}
        />
        <View style={styles.inline}>
          <View style={styles.grow}>
            <Field
              label="Fermer la piste (min)"
              keyboardType="number-pad"
              value={closure.minutes}
              onChangeText={(minutes) => setClosure({ ...closure, minutes })}
            />
          </View>
          <View style={styles.grow}>
            <Button label="Fermer et replanifier" variant="contour" onPress={closeCourt} />
          </View>
        </View>
        {preview ? (
          <View style={styles.preview}>
            <Text style={styles.label}>
              {preview.reason} : {preview.moves.length} match{preview.moves.length > 1 ? 's' : ''}{' '}
              déplacé
              {preview.moves.length > 1 ? 's' : ''}, {preview.teams.length} paire
              {preview.teams.length > 1 ? 's' : ''} à re-convoquer
            </Text>
            {preview.moves.map((mv) => {
              const m = byMatch.get(mv.matchId)
              const court = (cid?: string) => view.courts.find((c) => c.id === cid)?.name ?? '—'
              return (
                <Meta key={mv.matchId}>
                  {m?.eventLabel} · {m?.label} :{' '}
                  {mv.from ? `${clock(mv.from.start % 1440)} ${court(mv.from.courtId)}` : '—'} →{' '}
                  {mv.to ? `${clock(mv.to.start % 1440)} ${court(mv.to.courtId)}` : 'sans créneau'}
                </Meta>
              )
            })}
            {preview.violations.length ? (
              <ErrorText>
                {preview.violations.length} match(s) sans créneau après recalcul
              </ErrorText>
            ) : null}
            <View style={styles.inline}>
              <View style={styles.grow}>
                <Button label="Valider, enregistrer et re-convoquer" onPress={applyPreview} />
              </View>
              <View style={styles.grow}>
                <Button label="Annuler" variant="contour" onPress={() => setPreview(null)} />
              </View>
            </View>
          </View>
        ) : null}
      </View>
      <CourtClosures tournamentId={id} view={view} days={dates} onSaved={(v) => setView(v)} />
      <Button
        label="Programmation horaire du jour (PDF)"
        variant="contour"
        onPress={() => printHtml(timetableHtml(view, plan, dayIndex, dates[dayIndex] ?? ''))}
      />
      {input.days.length > 1 ? (
        <Choices
          options={input.days.map((_, i) => ({ value: String(i), label: `Jour ${i + 1}` }))}
          value={String(dayIndex)}
          onChange={(v) => setDayIndex(Number(v))}
        />
      ) : null}
      {error ? <ErrorText>{error}</ErrorText> : null}
      {alerts.length ? (
        <ErrorText>
          {alerts.length} alerte{alerts.length > 1 ? 's' : ''} :{' '}
          {[...new Set(alerts.map((a) => a.message))].slice(0, 3).join(' · ')}
        </ErrorText>
      ) : null}

      {sel ? (
        <View style={styles.panel}>
          <Text style={styles.label}>
            {sel.eventLabel} · {sel.label} : {sel.teamA ?? '?'} × {sel.teamB ?? '?'}
          </Text>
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
                Créneaux communs le {date} : {common.length ? common.join(', ') : 'aucun'}
              </Text>
            ) : null
          })()}
          {(alertsBy.get(sel.id) ?? []).map((a) => (
            <ErrorText key={a}>{a}</ErrorText>
          ))}
          <Choices
            options={view.courts.map((c) => ({ value: c.id, label: c.name }))}
            value={target.courtId || plan.get(sel.id)?.courtId || null}
            onChange={(courtId) => setTarget({ ...target, courtId })}
          />
          <View style={styles.inline}>
            <View style={styles.grow}>
              <Field
                label="Heure"
                placeholder="14:30"
                value={target.time}
                onChangeText={(time) => setTarget({ ...target, time })}
              />
            </View>
            <View style={styles.grow}>
              <Button
                label="Déplacer"
                variant="contour"
                onPress={() => {
                  const courtId = target.courtId || plan.get(sel.id)?.courtId
                  if (courtId && /^\d{1,2}:\d{2}$/.test(target.time))
                    moveTo(courtId, day.from - (day.from % 1440) + toMin(target.time))
                }}
              />
            </View>
          </View>
          {plan.has(sel.id) ? (
            <Button
              label={plan.get(sel.id)?.locked ? 'Déverrouiller' : 'Verrouiller ce créneau'}
              variant="discret"
              onPress={() => toggleLock(sel.id)}
            />
          ) : null}
          {wide ? <Meta>Ou touche une case de la grille pour l’y déplacer.</Meta> : null}
        </View>
      ) : null}

      {wide ? (
        <ScrollView horizontal>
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
                  {c.name}
                  {c.central ? ' ★' : ''}
                </Text>
                <View>
                  {rows.map((t) => (
                    <Pressable
                      key={t}
                      accessibilityLabel={`${c.name} ${clock(t % 1440)}`}
                      onPress={() => moveTo(c.id, t)}
                      style={[styles.cell, t % 60 === 0 && styles.cellHour]}
                    />
                  ))}
                  {dayMatches.filter(([, p]) => p.courtId === c.id).map(([mid]) => block(mid))}
                </View>
              </View>
            ))}
          </View>
        </ScrollView>
      ) : (
        dayMatches.map(([mid]) => (
          <View key={mid} style={styles.listRow}>
            <Text style={styles.courtName}>
              {view.courts.find((c) => c.id === plan.get(mid)?.courtId)?.name}
            </Text>
            <View style={styles.grow}>{block(mid)}</View>
          </View>
        ))
      )}
      {view.matches.some((m) => !plan.has(m.id) && !DONE.has(m.status)) ? (
        <Meta>
          {view.matches.filter((m) => !plan.has(m.id) && !DONE.has(m.status)).length} match(s) sans
          créneau.
        </Meta>
      ) : null}
    </>
  )

  const status = (m: ScheduleView['matches'][number], start: number) => {
    if (m.status === 'IN_PROGRESS') return <Tag label="En jeu" tone="live" />
    if (m.status === 'CALLED') return <Tag label="Appelé" tone="called" />
    if (m.status === 'FINISHED' || m.status === 'WALKOVER' || m.status === 'NOT_PLAYED')
      return <Tag label={m.status === 'FINISHED' ? 'Terminé' : 'Forfait'} tone="done" />
    const lateMin = m.scheduledAt
      ? Math.floor((Date.now() - Date.parse(m.scheduledAt)) / 60_000)
      : 0
    const sameDay = new Date().toDateString() === new Date(view.startsOn).toDateString()
    if (!sameDay) return <Tag label={clock(start % 1440)} tone="ok" />
    return lateMin > 0 ? (
      <Tag label={`+${lateMin} min`} tone="late" />
    ) : (
      <Tag label="À l’heure" tone="ok" />
    )
  }

  if (desktop)
    return (
      <ScrollView style={styles.page}>
        <PageHeader
          kicker={`${view.courts.length} pistes · fin estimée ${end([...plan.keys()])}${
            answers.waiting ? ` · ${answers.waiting} convocations sans réponse` : ''
          }`}
          title="Planning"
        >
          {events.length > 1 ? (
            <SwitchBar
              options={[
                { value: '', label: 'TOUTES' },
                ...events.map((e) => ({ value: e, label: e })),
              ]}
              value={only}
              onChange={setOnly}
            />
          ) : null}
          <DeskButton
            label="Appeler le suivant →"
            tone="piste"
            onPress={() => router.push({ pathname: '/terrains/[id]', params: { id } })}
          />
        </PageHeader>
        <TableHead columns={COLUMNS} />
        {dayMatches.map(([mid, p]) => {
          const m = byMatch.get(mid)
          if (!m || (only && m.eventLabel !== only)) return null
          const live = m.status === 'IN_PROGRESS'
          const court = view.courts.find((c) => c.id === p.courtId)?.name ?? '—'
          return (
            <TableRow key={mid} columns={COLUMNS} live={live} onPress={() => setSelected(mid)}>
              <Text style={[desk.big, live && desk.onLive]}>{clock(p.start % 1440)}</Text>
              <CourtLabel name={court} live={live} />
              <View>
                <Text style={[desk.pair, live && desk.onLive]} numberOfLines={1}>
                  {m.teamA ?? 'À définir'} × {m.teamB ?? 'À définir'}
                </Text>
                <Text style={[desk.small, live && desk.onLive]}>
                  {m.eventLabel} · {m.label}
                </Text>
              </View>
              <Text style={[desk.score, live && desk.onLive]}>
                {m.score?.map((g) => `${g.a}-${g.b}`).join(' ') ?? ''}
              </Text>
              {status(m, p.start)}
            </TableRow>
          )
        })}
        <View style={styles.deskTools}>
          <Text style={desk.h2}>Modifier le planning</Text>
          {tools}
        </View>
      </ScrollView>
    )

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <Header>
          <Kicker>
            FIN ESTIMÉE {end([...plan.keys()])} ·{' '}
            {events
              .map(
                (e) =>
                  `${e} ${end(view.matches.filter((m) => m.eventLabel === e).map((m) => m.id))}`,
              )
              .join(' · ')}
          </Kicker>
          <Title>Planning</Title>
          {answers.waiting || answers.declined ? (
            <Text
              style={answers.declined ? styles.error : styles.meta}
              onPress={() => router.push({ pathname: '/convocations/[id]', params: { id } })}
            >
              {answers.waiting} convoquée{answers.waiting > 1 ? 's' : ''} sans réponse
              {answers.declined
                ? ` · ${answers.declined} refus : match${answers.declined > 1 ? 's' : ''} à reprogrammer`
                : ''}{' '}
              →
            </Text>
          ) : null}
        </Header>
        {tools}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  durations: { fontFamily: fonts.mono, fontSize: 13, color: colors.grisTexte },
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, width: '100%' },
  deskTools: { padding: 32, gap: 12 },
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
