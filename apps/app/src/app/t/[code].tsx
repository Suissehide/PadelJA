import { colors, fonts, rules } from '@padelja/design-system'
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

const TABS = ['schedule', 'draws', 'pools', 'photos'] as const
const STATUS: Record<string, MessageKey> = {
  IN_PROGRESS: 'public.status.inProgress',
  FINISHED: 'public.status.finished',
}
const score = (s: { a: number; b: number }[] | null) =>
  s ? s.map((x) => `${x.a}-${x.b}`).join(' ') : ''

/** Page publique du tournoi (/t/CODE), sans compte : ordre de jeu, tableaux, poules, résultats en direct. */
export default function PublicTournamentScreen() {
  const { code } = useLocalSearchParams<{ code: string }>()
  const [view, setView] = useState<PublicLive | null>(null)
  const [tab, setTab] = useState<(typeof TABS)[number]>('schedule')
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
        <View style={styles.header}>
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
          <ShareButton
            code={view.tournament.code}
            kind={tab === 'schedule' ? 'schedule' : tab === 'draws' ? 'draw' : 'pools'}
            eventId={
              tab === 'schedule'
                ? undefined
                : view.events.find((e) => (tab === 'draws' ? e.draw : e.pools))?.id
            }
          />
        ) : null}
        {tab === 'schedule'
          ? view?.matches.map((m) => (
              <View key={m.id} style={styles.row}>
                <Text style={styles.time}>{hour(m.scheduledAt)}</Text>
                <View style={styles.grow}>
                  <Text style={styles.label}>
                    {m.teamA ?? tr('public.teamTbd')} — {m.teamB ?? tr('public.teamTbd')}
                  </Text>
                  <Text style={styles.meta}>
                    {m.court ?? tr('public.courtTbd')} · {m.eventLabel} · {m.label}
                  </Text>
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
                  <View key={m.id} style={styles.row}>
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
                      <View key={s.teamId} style={styles.row}>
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
  content: { padding: 20, gap: 12, maxWidth: 820, width: '100%', alignSelf: 'center' },
  header: {
    borderBottomWidth: rules.section,
    borderColor: colors.encre,
    paddingBottom: 12,
    gap: 6,
  },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
  register: {
    fontFamily: fonts.monoBold,
    fontSize: 16,
    color: colors.encre,
    textDecorationLine: 'underline',
  },
  title: { fontFamily: fonts.display, fontSize: 44, color: colors.encre },
  tabs: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  tab: {
    borderWidth: rules.ligne,
    borderColor: colors.encre,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  tabOn: { backgroundColor: colors.encre },
  tabText: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  tabTextOn: { color: colors.papier },
  block: { gap: 4 },
  section: { fontFamily: fonts.display, fontSize: 24, color: colors.encre, marginTop: 8 },
  grow: { flex: 1, gap: 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: rules.ligne,
    borderColor: colors.grisFond,
    paddingVertical: 8,
  },
  time: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.encre, minWidth: 90 },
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
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})
