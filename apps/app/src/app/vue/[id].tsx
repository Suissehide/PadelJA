import { colors, fonts, KeyFigures, Meta, Status, Timeline } from '@padelja/design-system'
import { type Dashboard, dashboard } from '@padelja/scheduler'
import type {
  CashSummary,
  Convocations,
  EventRegistrations,
  pendingScoresSchema,
  ScheduleView,
  TournamentDetail,
} from '@padelja/shared'
import { type Href, Link, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import type { z } from 'zod'
import { desk } from '@/components/Desk'
import { ShareTournament } from '@/components/ShareTournament'
import { PageHeader } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { localeTag, tr } from '@/lib/i18n'
import { useLive } from '@/lib/live'

type Pending = z.infer<typeof pendingScoresSchema>

const hhmm = (iso: string) =>
  new Date(iso).toLocaleTimeString(localeTag(), { hour: '2-digit', minute: '2-digit' })
const euros = (c: number) => tr.money(Math.round(c / 100) * 100)
const dayMonth = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString(localeTag(), { day: '2-digit', month: '2-digit' })
const GENDER_LONG = {
  get MEN() {
    return tr('gender.MEN')
  },
  get WOMEN() {
    return tr('gender.WOMEN')
  },
  get MIXED() {
    return tr('gender.MIXED')
  },
} as const
const names = (list: string[]) =>
  list.slice(0, 2).join(', ') + (list.length > 2 ? tr('vue.autres', { n: list.length - 2 }) : '')
const AFTER_REGISTRATION = new Set([
  'REGISTRATION_CLOSED',
  'DRAWS_PUBLISHED',
  'IN_PROGRESS',
  'FINISHED',
  'EXPORTED',
  'ARCHIVED',
])
const AFTER_DAY = new Set(['FINISHED', 'EXPORTED', 'ARCHIVED'])

type Data = {
  t: TournamentDetail
  regs: EventRegistrations[]
  view: ScheduleView
  d: Dashboard
  pending: Pending
  convocations: Convocations | null
  payments: CashSummary | null
}

/** Vue d'ensemble du tournoi (maquette Web 08) : chiffres clés, avancement, alertes, épreuves, à suivre. */
export default function OverviewScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const path = { params: { path: { tournamentId: id } } }
    const [t, view, pending, convocations, payments] = await Promise.all([
      api.GET('/tournaments/{tournamentId}', path),
      api.GET('/tournaments/{tournamentId}/schedule', path),
      api.GET('/tournaments/{tournamentId}/score-proposals', path),
      api.GET('/tournaments/{tournamentId}/convocations', path),
      api.GET('/tournaments/{tournamentId}/payments/summary', path),
    ])
    if (!t.data || !view.data) return setError(errorMessage(t.error ?? view.error))
    const regs = await Promise.all(
      t.data.events.map((e) =>
        api
          .GET('/tournaments/{tournamentId}/events/{eventId}/registrations', {
            params: { path: { tournamentId: id, eventId: e.id } },
          })
          .then((r) => r.data),
      ),
    )
    const [h, m] = view.data.dayEndsAt.split(':').map(Number)
    const end = new Date()
    end.setHours(h ?? 23, m ?? 0, 0, 0)
    setData({
      t: t.data,
      regs: regs.filter((r): r is EventRegistrations => !!r),
      view: view.data,
      d: dashboard(view.data.matches, view.data.courts.length, new Date(), end),
      pending: pending.data ?? [],
      convocations: convocations.data ?? null,
      payments: payments.data ?? null,
    })
  }, [id])
  useEffect(() => {
    load()
    const timer = setInterval(load, 60_000)
    return () => clearInterval(timer)
  }, [load])
  useLive(id, 'ja', load)

  if (!data)
    return (
      <View style={styles.page}>
        <PageHeader title={tr('ja.vueEnsemble')} />
        <View style={styles.pad}>
          <Meta>{error ?? tr('common.loading')}</Meta>
        </View>
      </View>
    )
  return <Overview data={data} />
}

function Overview({ data: { t, regs, view, d, pending, convocations, payments } }: { data: Data }) {
  const now = Date.now()
  const confirmed = regs.flatMap((r) => r.registrations.filter((g) => g.status === 'CONFIRMED'))
  const toValidate = regs.flatMap((r) =>
    r.registrations.filter((g) => g.status === 'PENDING_VALIDATION'),
  )
  const capacity = t.events.reduce((s, e) => s + e.maxTeams, 0)
  const cashed = (payments?.pairs ?? []).reduce((s, p) => s + p.onlineCents + p.onSiteCents, 0)
  const unpaid = (payments?.pairs ?? []).filter((p) => p.remainingCents > 0)
  const teams = convocations?.teams ?? []
  const sent = teams.filter((c) => c.sentAt)
  const unread = sent.filter((c) => !c.readAt)
  const present = new Set(teams.filter((c) => c.checkedInAt).map((c) => c.teamId))
  const upcoming = view.matches
    .filter((m) => (m.status === 'PENDING' || m.status === 'READY') && m.scheduledAt)
    .sort((a, b) => (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? ''))
  const absent = view.matches.filter(
    (m) => m.status === 'CALLED' && [m.teamAId, m.teamBId].some((x) => x && !present.has(x)),
  )
  const go = (pathname: string, extra?: Record<string, string>) =>
    ({ pathname, params: { id: t.id, ...extra } }) as Href
  const firstEvent = t.events[0]?.id ?? ''

  const steps = [
    {
      label: tr('public.step.registration'),
      done: AFTER_REGISTRATION.has(t.status),
      detail:
        t.status === 'DRAFT'
          ? tr('vue.pasEncoreOuvertes')
          : AFTER_REGISTRATION.has(t.status)
            ? tr('public.step.registrationClosed')
            : tr('vue.pairesSur', { a: confirmed.length, b: capacity }),
    },
    {
      label: tr('ja.tirage'),
      done: regs.length > 0 && regs.every((r) => r.seededAt),
      detail: regs.every((r) => r.seededAt) && regs.length ? tr('vue.fait') : tr('ja.faire'),
    },
    {
      label: tr('ja.planning'),
      done: view.matches.some((m) => m.scheduledAt),
      detail: view.matches.some((m) => m.scheduledAt) ? tr('vue.publie') : tr('ja.faire'),
    },
    {
      label: tr('public.step.convocations'),
      done: sent.length > 0,
      detail: sent.length
        ? tr('vue.lues', { a: sent.length - unread.length, b: sent.length })
        : tr('ja.envoyer'),
    },
    {
      label: tr('vue.jour'),
      done: AFTER_DAY.has(t.status),
      detail:
        t.status === 'IN_PROGRESS'
          ? tr('ja.cours2')
          : AFTER_DAY.has(t.status)
            ? tr('ja.termine')
            : tr('vue.texte', { startsOn: dayMonth(t.startsOn) }),
    },
    {
      label: tr('ja.cloture'),
      done: t.status === 'EXPORTED' || t.status === 'ARCHIVED',
      detail: tr('vue.exportMojaRapport'),
    },
  ]
  const current = t.status === 'IN_PROGRESS' ? 4 : steps.findIndex((s) => !s.done)

  const alerts: Alert[] = []
  // Tournoi annulé : plus rien à faire, seulement le bilan des remboursements
  if (t.status === 'CANCELLED')
    alerts.push({
      status: 'forfait',
      tag: tr('club.public.cancelled'),
      title: tr('mail.notice.title.CANCELLED'),
      detail: tr('cancel.refunds'),
      action: tr('cancel.report'),
      href: go('/tournoi/[id]'),
    })
  if (d.avgDelayMin >= 10 && upcoming.some((m) => Date.parse(m.scheduledAt ?? '') > now))
    alerts.push({
      status: 'retard',
      tag: tr('ja.retard'),
      title: tr('vue.matchsDecalerMin', { n: upcoming.length, avgDelayMin: d.avgDelayMin }),
      detail: tr('vue.prochainMatchPrevu', { scheduledAt: hhmm(upcoming[0]?.scheduledAt ?? '') }),
      action: tr('vue.decaler'),
      href: go('/planning/[id]'),
    })
  if (absent.length)
    alerts.push({
      status: 'retard',
      tag: tr('vue.absents'),
      title: tr.n('vue.matchAppeleSansPaires', absent.length),
      detail: names(absent.map((m) => `${m.teamA} - ${m.teamB}`)),
      action: tr('ja.rappeler'),
      href: go('/pointage/[id]'),
    })
  if (pending.length)
    alerts.push({
      status: 'appele',
      tag: tr('ja.valider2'),
      title: tr.n('vue.scoreSaisiParQr', pending.length),
      detail: names(pending.map((p) => `${p.teamA} - ${p.teamB}`)),
      action: tr('ja.valider'),
      href: go('/terrains/[id]'),
    })
  if (toValidate.length)
    alerts.push({
      status: 'appele',
      tag: tr('vue.inscription'),
      title: tr.n('vue.inscriptionValider', toValidate.length),
      detail: names(toValidate.map((g) => g.players.map((p) => p.lastName).join(' / '))),
      action: tr('ja.valider'),
      href: go('/tournoi/[id]'),
    })
  if (unpaid.length)
    alerts.push({
      status: 'attente',
      tag: tr('ja.paiement'),
      title: tr.n('vue.paireRegler', unpaid.length),
      detail: `${names(unpaid.map((p) => p.team))} · ${euros(unpaid.reduce((s, p) => s + p.remainingCents, 0))}`,
      action: tr('ja.encaisser'),
      href: go('/caisse/[id]'),
    })
  if (unread.length)
    alerts.push({
      status: 'attente',
      tag: tr('mine.convocation'),
      title: tr.n('vue.convocationNonLue', unread.length),
      detail: names(unread.map((c) => c.team)),
      action: tr('ja.relancer'),
      href: go('/convocations/[id]'),
    })

  const today = new Date()
    .toLocaleDateString(localeTag(), { weekday: 'short', day: 'numeric', month: 'long' })
    .replace('.', '')
  return (
    <ScrollView style={styles.page}>
      <PageHeader
        kicker={`${t.name} · ${today} · ${hhmm(new Date().toISOString())}`}
        title={tr('ja.vueEnsemble')}
      >
        <ShareTournament code={t.code} menu />
        <KeyFigures
          items={[
            { label: tr('ja.paires'), value: `${confirmed.length} / ${capacity}` },
            { label: tr('ja.matchs'), value: `${d.done} / ${d.total}` },
            { label: tr('ja.encaisse'), value: euros(cashed) },
            { label: tr('vue.finEstimee'), value: d.estimatedEnd ? hhmm(d.estimatedEnd) : '—' },
          ]}
        />
      </PageHeader>
      <View style={styles.timeline}>
        <Timeline
          items={steps.map((s, i) => ({
            label: tr.label(s.label),
            detail: s.detail,
            state: s.done ? 'done' : i === current ? 'current' : 'todo',
          }))}
        />
      </View>
      <View style={styles.columns}>
        <View style={styles.main}>
          <Text style={styles.h2}>{tr('vue.alertes', { n: alerts.length })}</Text>
          <View style={styles.list}>
            {alerts.map((a) => (
              <AlertRow key={a.tag + a.title} {...a} />
            ))}
            {alerts.length === 0 ? (
              <Text style={styles.empty}>{tr('vue.rienSignalerToutEst')}</Text>
            ) : null}
          </View>
        </View>
        <View style={styles.side}>
          <Text style={styles.h2}>{tr('public.before.events')}</Text>
          {t.events.map((e) => {
            const r = regs.find((x) => x.eventId === e.id)
            const stats = d.events.find((x) => x.eventId === e.id)
            const matches = view.matches.filter((m) => m.eventId === e.id)
            const pools = new Set(
              matches.map((m) => /^Poule (\S+)/.exec(m.label)?.[1]).filter(Boolean),
            ).size
            const next = upcoming.find((m) => m.eventId === e.id)
            const count = r?.registrations.filter((g) => g.status === 'CONFIRMED').length ?? 0
            const status = !matches.length
              ? tr('vue.tirageFaire')
              : stats && stats.done === stats.total
                ? tr('ja.terminee')
                : next?.scheduledAt
                  ? tr('vue.matchs', {
                      done: stats?.done ?? 0,
                      total: stats?.total ?? 0,
                      round: tr.label(next.label.split(' · ')[0]),
                      scheduledAt: hhmm(next.scheduledAt),
                    })
                  : tr('vue.matchsSur', { a: stats?.done ?? 0, b: stats?.total ?? 0 })
            return (
              <Link key={e.id} href={go('/epreuve/[id]', { id: e.id, tournamentId: t.id })} asChild>
                <Pressable style={styles.event}>
                  <View style={styles.eventHead}>
                    <Text style={styles.eventName}>
                      {e.category} {GENDER_LONG[e.gender]}
                    </Text>
                    <Text style={styles.eventMeta}>
                      {tr('vue.paires', {
                        count,
                        pools: pools ? ` · ${tr.n('vue.poules', pools)}` : '',
                      })}
                    </Text>
                  </View>
                  <Text style={styles.eventStatus}>{status}</Text>
                  <View style={styles.bar}>
                    <View
                      style={[
                        styles.fill,
                        { width: `${stats?.total ? (stats.done / stats.total) * 100 : 0}%` },
                      ]}
                    />
                  </View>
                </Pressable>
              </Link>
            )
          })}
          <Text style={[styles.h2, styles.later]}>{tr('vue.suivre')}</Text>
          {upcoming.slice(0, 4).map((m) => (
            <View key={m.id} style={styles.next}>
              <Text style={styles.nextTime}>{hhmm(m.scheduledAt ?? '')}</Text>
              <Text style={styles.nextText}>
                {tr.label(m.label)} {tr.label(m.eventLabel)}
                {m.courtId
                  ? tr('vue.sur', { name: view.courts.find((c) => c.id === m.courtId)?.name ?? '' })
                  : ''}
              </Text>
            </View>
          ))}
          {upcoming.length === 0 ? (
            <Text style={styles.empty}>{tr('vue.aucunMatchProgrammeVenir')}</Text>
          ) : null}
          {firstEvent ? null : <Meta>{tr('vue.aucuneEpreuve')}</Meta>}
        </View>
      </View>
    </ScrollView>
  )
}

type Alert = {
  status: 'retard' | 'appele' | 'attente' | 'forfait'
  tag: string
  title: string
  detail: string
  action: string
  href: Href
}

/** Ligne d'alerte : étiquette, ce qui se passe, et le lien qui règle le problème. */
function AlertRow({ status, tag, title, detail, action, href }: Alert) {
  return (
    <View style={styles.alert}>
      <View style={styles.alertTag}>
        <Status status={status} label={tag.toUpperCase()} />
      </View>
      <View style={styles.alertText}>
        <Text style={styles.alertTitle}>{title}</Text>
        <Text style={styles.alertDetail}>{detail}</Text>
      </View>
      <Link href={href} style={styles.alertAction}>
        {action} →
      </Link>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  pad: { padding: 32 },
  timeline: {
    paddingHorizontal: 32,
    paddingVertical: 24,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  columns: { flexDirection: 'row', flex: 1 },
  main: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 18,
    paddingHorizontal: 32,
    borderRightWidth: 1.5,
    borderColor: colors.encre,
  },
  side: { width: 420, paddingVertical: 18, paddingHorizontal: 28, gap: 6 },
  h2: { ...desk.h2, fontSize: 30, lineHeight: 34, paddingBottom: 6 },
  later: { marginTop: 14 },
  list: { borderTopWidth: 1.5, borderColor: colors.encre },
  empty: { ...desk.body, paddingVertical: 14, color: colors.grisTexte },
  alert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  alertTag: { width: 130 },
  alertText: { flex: 1, minWidth: 0, gap: 3 },
  alertTitle: {
    fontFamily: fonts.display,
    fontSize: 19,
    lineHeight: 21,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  alertDetail: { fontFamily: fonts.monoMedium, fontSize: 13, lineHeight: 19, color: '#333333' },
  alertAction: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    color: colors.encre,
    textDecorationLine: 'underline',
  },
  event: { gap: 8, paddingVertical: 14, borderBottomWidth: 1.5, borderColor: colors.encre },
  eventHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  eventName: {
    fontFamily: fonts.display,
    fontSize: 20,
    lineHeight: 22,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  eventMeta: { fontFamily: fonts.monoBold, fontSize: 12, color: '#555555' },
  eventStatus: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.encre },
  bar: { height: 8, backgroundColor: '#DDDDDD' },
  fill: { height: '100%', backgroundColor: colors.piste },
  next: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  nextTime: { fontFamily: fonts.display, fontSize: 20, minWidth: 56, color: colors.encre },
  nextText: { flex: 1, fontFamily: fonts.monoMedium, fontSize: 14, color: colors.encre },
})
