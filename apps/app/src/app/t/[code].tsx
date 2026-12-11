import { colors, fonts } from '@padelja/design-system'
import type { MessageKey, PublicLive } from '@padelja/shared'
import { type Href, Link, useLocalSearchParams } from 'expo-router'
import Head from 'expo-router/head'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ClubBrandBar, PoweredBy } from '@/components/ClubBrand'
import { LanguagePicker } from '@/components/LanguagePicker'
import { PhotoGallery } from '@/components/PhotoGallery'
import { ShareButton } from '@/components/ShareButton'
import { SponsorStrip } from '@/components/SponsorStrip'
import { api, errorMessage } from '@/lib/api'
import { API_URL } from '@/lib/auth'
import { useT } from '@/lib/i18n'
import { useLive } from '@/lib/live'
import { SITE_URL } from '@/lib/site'

const TABS = ['live', 'schedule', 'pools', 'draws', 'photos'] as const
const STATUS: Record<string, MessageKey> = {
  IN_PROGRESS: 'public.status.inProgress',
  FINISHED: 'public.status.finished',
}
const shortCourt = (c: string) => c.replace(/^piste\s*/i, 'P')
const score = (s: { a: number; b: number }[] | null) =>
  s ? s.map((x) => `${x.a}-${x.b}`).join(' ') : ''

/** Page publique du tournoi (/t/CODE), sans compte : ordre de jeu, tableaux, poules, résultats en direct. */
export default function PublicTournamentScreen() {
  const { code } = useLocalSearchParams<{ code: string }>()
  const [view, setView] = useState<PublicLive | null>(null)
  const [tab, setTab] = useState<(typeof TABS)[number]>('live')
  const [error, setError] = useState<string | null>(null)
  const tr = useT()
  const hour = (iso: string | null) =>
    iso
      ? tr.date(iso, { weekday: 'short', hour: '2-digit', minute: '2-digit' })
      : tr('public.timeTbd')

  const load = useCallback(async () => {
    const res = await api.GET('/public/tournaments/{code}/live', {
      params: { path: { code: code.toUpperCase() } },
    })
    if (!res.data) return setError(errorMessage(res.error))
    setError(null)
    setView(res.data)
  }, [code])
  useEffect(() => {
    load()
    // Repli si le temps réel ne passe pas (réseau d'entreprise, proxy)
    const timer = setInterval(load, 15_000)
    return () => clearInterval(timer)
  }, [load])
  useLive(view?.tournament.id, 'public', load)

  const t = view?.tournament
  return (
    <SafeAreaView style={styles.page}>
      {t ? (
        <Head>
          <title>{`${t.name} · ${t.clubName} · Padel JA`}</title>
          <meta property="og:title" content={t.name} />
          <meta
            property="og:description"
            content={tr('public.ogDescription', {
              club: t.clubName,
              from: t.startsOn,
              to: t.endsOn,
            })}
          />
          <meta
            property="og:image"
            content={`${API_URL}/public/tournaments/${t.code}/share.png?kind=schedule`}
          />
          <meta name="twitter:card" content="summary_large_image" />
        </Head>
      ) : null}
      <ScrollView contentContainerStyle={styles.content}>
        <ClubBrandBar brand={view?.brand} />
        <View style={[styles.header, { backgroundColor: view?.brand?.color ?? colors.piste }]}>
          <Text style={styles.kicker}>
            {t
              ? tr('public.kicker', {
                  club: t.clubName,
                  from: t.startsOn,
                  to: t.endsOn,
                  code: t.code,
                }).toUpperCase()
              : 'PADEL JA'}
          </Text>
          <Text style={styles.title}>{t?.name ?? (error ? tr('public.notFound') : '…')}</Text>
          {view ? (
            <Text style={styles.info}>
              {view.events.map((e) => e.label).join(' · ')} ·{' '}
              {tr('public.played', {
                done: view.matches.filter((m) => m.status === 'FINISHED' || m.status === 'WALKOVER')
                  .length,
                total: view.matches.length,
              })}
            </Text>
          ) : null}
          {t?.status === 'REGISTRATION_OPEN' ? (
            <Link
              href={{ pathname: '/inscription/[code]', params: { code: t.code } }}
              style={styles.register}
            >
              {tr('public.register')}
            </Link>
          ) : null}
          {t?.status === 'FINISHED' || t?.status === 'EXPORTED' ? (
            <Link
              href={{ pathname: '/podium/[code]', params: { code: t.code } }}
              style={styles.register}
            >
              {tr('public.podium')}
            </Link>
          ) : null}
          <Link href={`${SITE_URL}/outils/simulateurs` as Href} style={styles.register}>
            {tr('public.simulators')}
          </Link>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <View style={styles.tabs}>
          {TABS.map((x) => (
            <Pressable
              key={x}
              onPress={() => setTab(x)}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === x }}
              style={[styles.tab, tab === x && styles.tabOn]}
            >
              <Text style={[styles.tabText, tab === x && styles.tabTextOn]}>
                {tr(`public.tab.${x}`)}
              </Text>
            </Pressable>
          ))}
        </View>

        {view && tab !== 'photos' ? (
          <View style={styles.share}>
            <ShareButton
              code={view.tournament.code}
              kind={
                tab === 'schedule' || tab === 'live'
                  ? 'schedule'
                  : tab === 'draws'
                    ? 'draw'
                    : 'pools'
              }
              eventId={
                tab === 'schedule' || tab === 'live'
                  ? undefined
                  : view.events.find((e) => (tab === 'draws' ? e.draw : e.pools))?.id
              }
            />
          </View>
        ) : null}
        {tab === 'live'
          ? view?.courts.map((c) => {
              const onCourt = view.matches.filter((m) => m.court === c)
              const live = onCourt.find((m) => m.status === 'IN_PROGRESS')
              const next = onCourt.find((m) => ['PENDING', 'READY', 'CALLED'].includes(m.status))
              const m = live ?? next
              return (
                <View key={c} style={styles.court}>
                  <Text style={[styles.courtName, shortCourt(c).length > 3 && styles.courtLong]}>
                    {shortCourt(c)}
                  </Text>
                  <View style={styles.grow}>
                    <Text style={[styles.meta, live && styles.liveText]}>
                      {live
                        ? `● ${tr('public.status.inProgress')}`
                        : m
                          ? `${tr('public.next')} · ${hour(m.scheduledAt)}`
                          : tr('public.courtFree')}
                      {m ? ` · ${m.eventLabel} · ${m.label}` : ''}
                    </Text>
                    {m ? (
                      <>
                        <Text style={styles.team}>{m.teamA ?? tr('public.teamTbd')}</Text>
                        <Text style={styles.team}>{m.teamB ?? tr('public.teamTbd')}</Text>
                      </>
                    ) : null}
                  </View>
                </View>
              )
            })
          : null}
        {tab === 'schedule'
          ? view?.matches.map((m) => (
              <View key={m.id} style={styles.row}>
                <View style={styles.timeCol}>
                  <Text style={styles.time}>
                    {m.scheduledAt
                      ? tr.date(m.scheduledAt, { hour: '2-digit', minute: '2-digit' })
                      : '—'}
                  </Text>
                  {m.court ? (
                    <Text style={styles.timeCourt} numberOfLines={1}>
                      {shortCourt(m.court)}
                    </Text>
                  ) : null}
                </View>
                <View style={styles.grow}>
                  <Text style={styles.meta}>
                    {m.eventLabel} · {m.label}
                  </Text>
                  <Text style={styles.team}>{m.teamA ?? tr('public.teamTbd')}</Text>
                  <Text style={styles.team}>× {m.teamB ?? tr('public.teamTbd')}</Text>
                </View>
                {m.status === 'WALKOVER' ? (
                  <Text style={styles.badge}>W.O.</Text>
                ) : STATUS[m.status] ? (
                  <Text style={styles.badge}>{tr(STATUS[m.status] as MessageKey)}</Text>
                ) : null}
              </View>
            ))
          : null}

        {tab === 'draws'
          ? view?.events.map((e) => (
              <View key={e.id} style={styles.block}>
                <Text style={styles.section}>{e.label}</Text>
                {!e.draw ? <Text style={styles.meta}>{tr('public.drawNotPublished')}</Text> : null}
                {e.draw && view ? (
                  <Link
                    href={{
                      pathname: '/verification/[code]',
                      params: { code: view.tournament.code, event: e.id },
                    }}
                    style={styles.meta}
                  >
                    {tr('public.verifyDraw')} →
                  </Link>
                ) : null}
                {e.draw?.matches.map((m) => (
                  <View key={m.id} style={[styles.row, styles.rowIn]}>
                    <View style={styles.grow}>
                      <Text style={styles.meta}>{m.label}</Text>
                      {[
                        [m.teamAId, m.teamA],
                        [m.teamBId, m.teamB],
                      ].map(([id, name], i) => (
                        <Text
                          // biome-ignore lint/suspicious/noArrayIndexKey: deux lignes fixes
                          key={i}
                          style={[styles.label, id && id === m.winnerId ? styles.winner : null]}
                        >
                          {name ?? '—'}
                        </Text>
                      ))}
                    </View>
                    <Text style={styles.score}>
                      {m.walkover ? 'W.O.' : score(m.score)}
                      {m.status === 'IN_PROGRESS' ? tr('public.status.inProgress') : ''}
                    </Text>
                  </View>
                ))}
              </View>
            ))
          : null}

        {tab === 'pools'
          ? view?.events.map((e) =>
              e.pools?.pools.map((p) => {
                const name = new Map(p.teams.map((x) => [x.teamId, x.label]))
                return (
                  <View key={`${e.id}${p.name}`} style={styles.block}>
                    <Text style={styles.section}>
                      {tr('public.pool', { event: e.label, name: p.name })}
                    </Text>
                    {p.standings.map((s) => (
                      <View key={s.teamId} style={[styles.row, styles.rowIn]}>
                        <Text style={styles.time}>{s.rank}</Text>
                        <Text style={[styles.label, styles.grow]}>{name.get(s.teamId)}</Text>
                        <Text style={styles.score}>
                          {tr('public.poolPoints', {
                            points: s.points,
                            won: s.won,
                            played: s.played,
                          })}
                        </Text>
                      </View>
                    ))}
                    {p.matches
                      .filter((m) => m.score || m.walkover)
                      .map((m) => (
                        <Text key={m.id} style={styles.meta}>
                          {name.get(m.teamAId)} — {name.get(m.teamBId)} :{' '}
                          {m.walkover ? 'W.O.' : score(m.score)}
                        </Text>
                      ))}
                  </View>
                )
              }),
            )
          : null}
        {tab === 'pools' && view && !view.events.some((e) => e.pools) ? (
          <Text style={styles.meta}>{tr('public.noPools')}</Text>
        ) : null}
        {tab === 'photos' && t ? <PhotoGallery code={t.code} tournamentId={t.id} /> : null}
        {view ? <SponsorStrip code={view.tournament.code} tv={view.tv} /> : null}
        <PoweredBy brand={view?.brand} />
        <LanguagePicker />
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { paddingBottom: 20, gap: 12, maxWidth: 820, width: '100%', alignSelf: 'center' },
  header: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 16, gap: 6 },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.blanc },
  info: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  register: {
    fontFamily: fonts.monoBold,
    fontSize: 15,
    color: colors.blanc,
    textDecorationLine: 'underline',
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 60,
    lineHeight: 62,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  tabs: { flexDirection: 'row', marginTop: -12, borderBottomWidth: 1.5, borderColor: colors.encre },
  tab: {
    flexGrow: 1,
    alignItems: 'center',
    borderRightWidth: 1.5,
    borderColor: colors.encre,
    paddingHorizontal: 8,
    paddingVertical: 14,
  },
  court: {
    flexDirection: 'row',
    gap: 16,
    alignItems: 'center',
    marginHorizontal: 20,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
    paddingBottom: 12,
  },
  courtName: {
    fontFamily: fonts.display,
    fontSize: 64,
    lineHeight: 68,
    color: colors.piste,
    minWidth: 70,
  },
  courtLong: { fontSize: 26, lineHeight: 30, width: 96, minWidth: 0 },
  team: {
    fontFamily: fonts.display,
    fontSize: 22,
    lineHeight: 26,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  liveText: { color: colors.piste, fontFamily: fonts.monoBold },
  timeCol: { width: 78 },
  timeCourt: { fontFamily: fonts.display, fontSize: 22, color: colors.piste },
  tabOn: { backgroundColor: colors.encre },
  tabText: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  tabTextOn: { color: colors.papier },
  block: { gap: 4, marginHorizontal: 20 },
  rowIn: { marginHorizontal: 0 },
  share: { marginHorizontal: 20 },
  section: { fontFamily: fonts.display, fontSize: 24, color: colors.encre, marginTop: 8 },
  grow: { flex: 1, gap: 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 20,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
    paddingVertical: 10,
  },
  time: {
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 34,
    color: colors.encre,
    minWidth: 48,
  },
  label: {
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  winner: { fontFamily: fonts.monoBold, textDecorationLine: 'underline' },
  meta: { fontFamily: fonts.mono, fontSize: 13, color: colors.grisTexte },
  score: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.encre },
  badge: {
    fontFamily: fonts.monoBold,
    fontSize: 11,
    color: colors.papier,
    backgroundColor: colors.encre,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte, marginHorizontal: 20 },
})
