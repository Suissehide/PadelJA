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
import { useLive } from '@/lib/live'

type Pending = z.infer<typeof pendingScoresSchema>

const hhmm = (iso: string) =>
  new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
const euros = (c: number) => `${Math.round(c / 100).toLocaleString('fr-FR')} €`
const dayMonth = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })
const GENDER_LONG = { MEN: 'Messieurs', WOMEN: 'Dames', MIXED: 'Mixte' } as const
const names = (list: string[]) =>
  list.slice(0, 2).join(', ') + (list.length > 2 ? ` et ${list.length - 2} autres` : '')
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
        <PageHeader title="Vue d'ensemble" />
        <View style={styles.pad}>
          <Meta>{error ?? 'Chargement…'}</Meta>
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
      label: 'Inscriptions',
      done: AFTER_REGISTRATION.has(t.status),
      detail:
        t.status === 'DRAFT'
          ? 'Pas encore ouvertes'
          : AFTER_REGISTRATION.has(t.status)
            ? 'Closes'
            : `${confirmed.length} / ${capacity} paires`,
    },
    {
      label: 'Tirage',
      done: regs.length > 0 && regs.every((r) => r.seededAt),
      detail: regs.every((r) => r.seededAt) && regs.length ? 'Fait' : 'À faire',
    },
    {
      label: 'Planning',
      done: view.matches.some((m) => m.scheduledAt),
      detail: view.matches.some((m) => m.scheduledAt) ? 'Publié' : 'À faire',
    },
    {
      label: 'Convocations',
      done: sent.length > 0,
      detail: sent.length ? `${sent.length - unread.length} / ${sent.length} lues` : 'À envoyer',
    },
    {
      label: 'Jour J',
      done: AFTER_DAY.has(t.status),
      detail:
        t.status === 'IN_PROGRESS'
          ? 'En cours'
          : AFTER_DAY.has(t.status)
            ? 'Terminé'
            : `Le ${dayMonth(t.startsOn)}`,
    },
    {
      label: 'Clôture',
      done: t.status === 'EXPORTED' || t.status === 'ARCHIVED',
      detail: 'Export MOJA, rapport',
    },
  ]
  const current = t.status === 'IN_PROGRESS' ? 4 : steps.findIndex((s) => !s.done)

  const alerts: Alert[] = []
  if (d.avgDelayMin >= 10 && upcoming.some((m) => Date.parse(m.scheduledAt ?? '') > now))
    alerts.push({
      status: 'retard',
      tag: 'Retard',
      title: `${upcoming.length} matchs à décaler · +${d.avgDelayMin} min`,
      detail: `Prochain match prévu à ${hhmm(upcoming[0]?.scheduledAt ?? '')}`,
      action: 'Décaler',
      href: go('/planning/[id]'),
    })
  if (absent.length)
    alerts.push({
      status: 'retard',
      tag: 'Absents',
      title: `${absent.length} match${absent.length > 1 ? 's' : ''} appelé${absent.length > 1 ? 's' : ''} sans les paires`,
      detail: names(absent.map((m) => `${m.teamA} - ${m.teamB}`)),
      action: 'Rappeler',
      href: go('/pointage/[id]'),
    })
  if (pending.length)
    alerts.push({
      status: 'appele',
      tag: 'À valider',
      title: `${pending.length} score${pending.length > 1 ? 's' : ''} saisi${pending.length > 1 ? 's' : ''} par QR`,
      detail: names(pending.map((p) => `${p.teamA} - ${p.teamB}`)),
      action: 'Valider',
      href: go('/terrains/[id]'),
    })
  if (toValidate.length)
    alerts.push({
      status: 'appele',
      tag: 'Inscription',
      title: `${toValidate.length} inscription${toValidate.length > 1 ? 's' : ''} à valider`,
      detail: names(toValidate.map((g) => g.players.map((p) => p.lastName).join(' / '))),
      action: 'Valider',
      href: go('/tournoi/[id]'),
    })
  if (unpaid.length)
    alerts.push({
      status: 'attente',
      tag: 'Paiement',
      title: `${unpaid.length} paire${unpaid.length > 1 ? 's' : ''} à régler`,
      detail: `${names(unpaid.map((p) => p.team))} · ${euros(unpaid.reduce((s, p) => s + p.remainingCents, 0))}`,
      action: 'Encaisser',
      href: go('/caisse/[id]'),
    })
  if (unread.length)
    alerts.push({
      status: 'attente',
      tag: 'Convocation',
      title: `${unread.length} convocation${unread.length > 1 ? 's' : ''} non lue${unread.length > 1 ? 's' : ''}`,
      detail: names(unread.map((c) => c.team)),
      action: 'Relancer',
      href: go('/convocations/[id]'),
    })

  const today = new Date()
    .toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long' })
    .replace('.', '')
  return (
    <ScrollView style={styles.page}>
      <PageHeader
        kicker={`${t.name} · ${today} · ${hhmm(new Date().toISOString())}`}
        title="Vue d'ensemble"
      >
        <ShareTournament code={t.code} label="Partager ▾" />
        <KeyFigures
          items={[
            { label: 'Paires', value: `${confirmed.length} / ${capacity}` },
            { label: 'Matchs', value: `${d.done} / ${d.total}` },
            { label: 'Encaissé', value: euros(cashed) },
            { label: 'Fin estimée', value: d.estimatedEnd ? hhmm(d.estimatedEnd) : '—' },
          ]}
        />
      </PageHeader>
      <View style={styles.timeline}>
        <Timeline
          items={steps.map((s, i) => ({
            label: s.label,
            detail: s.detail,
            state: s.done ? 'done' : i === current ? 'current' : 'todo',
          }))}
        />
      </View>
      <View style={styles.columns}>
        <View style={styles.main}>
          <Text style={styles.h2}>Alertes · {alerts.length}</Text>
          <View style={styles.list}>
            {alerts.map((a) => (
              <AlertRow key={a.tag + a.title} {...a} />
            ))}
            {alerts.length === 0 ? (
              <Text style={styles.empty}>Rien à signaler : tout est en ordre.</Text>
            ) : null}
          </View>
        </View>
        <View style={styles.side}>
          <Text style={styles.h2}>Épreuves</Text>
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
              ? 'Tirage à faire'
              : stats && stats.done === stats.total
                ? 'Terminée'
                : next?.scheduledAt
                  ? `${stats?.done ?? 0} / ${stats?.total ?? 0} matchs · ${next.label.split(' · ')[0]} à ${hhmm(next.scheduledAt)}`
                  : `${stats?.done ?? 0} / ${stats?.total ?? 0} matchs`
            return (
              <Link key={e.id} href={go('/epreuve/[id]', { id: e.id, tournamentId: t.id })} asChild>
                <Pressable style={styles.event}>
                  <View style={styles.eventHead}>
                    <Text style={styles.eventName}>
                      {e.category} {GENDER_LONG[e.gender]}
                    </Text>
                    <Text style={styles.eventMeta}>
                      {count} paires{pools ? ` · ${pools} poules` : ''}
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
          <Text style={[styles.h2, styles.later]}>À suivre</Text>
          {upcoming.slice(0, 4).map((m) => (
            <View key={m.id} style={styles.next}>
              <Text style={styles.nextTime}>{hhmm(m.scheduledAt ?? '')}</Text>
              <Text style={styles.nextText}>
                {m.label} {m.eventLabel}
                {m.courtId ? ` sur ${view.courts.find((c) => c.id === m.courtId)?.name ?? ''}` : ''}
              </Text>
            </View>
          ))}
          {upcoming.length === 0 ? (
            <Text style={styles.empty}>Aucun match programmé à venir.</Text>
          ) : null}
          {firstEvent ? null : <Meta>Aucune épreuve.</Meta>}
        </View>
      </View>
    </ScrollView>
  )
}

type Alert = {
  status: 'retard' | 'appele' | 'attente'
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
