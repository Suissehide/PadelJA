import { colors, fonts, rules } from '@padelja/design-system'
import type { PublicLive } from '@padelja/shared'
import { Link, useLocalSearchParams } from 'expo-router'
import Head from 'expo-router/head'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ClubBrandBar, PoweredBy } from '@/components/ClubBrand'
import { PhotoGallery } from '@/components/PhotoGallery'
import { ShareButton } from '@/components/ShareButton'
import { api, errorMessage } from '@/lib/api'
import { API_URL } from '@/lib/auth'
import { useLive } from '@/lib/live'

const TABS = ['Ordre de jeu', 'Tableaux', 'Poules', 'Photos'] as const
const STATUS: Record<string, string> = {
  IN_PROGRESS: 'EN COURS',
  FINISHED: 'TERMINÉ',
  WALKOVER: 'W.O.',
}
const hour = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString('fr-FR', {
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Europe/Paris',
      })
    : 'horaire à venir'
const score = (s: { a: number; b: number }[] | null) =>
  s ? s.map((x) => `${x.a}-${x.b}`).join(' ') : ''

/** Page publique du tournoi (/t/CODE), sans compte : ordre de jeu, tableaux, poules, résultats en direct. */
export default function PublicTournamentScreen() {
  const { code } = useLocalSearchParams<{ code: string }>()
  const [view, setView] = useState<PublicLive | null>(null)
  const [tab, setTab] = useState<(typeof TABS)[number]>('Ordre de jeu')
  const [error, setError] = useState<string | null>(null)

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
            content={`${t.clubName}, du ${t.startsOn} au ${t.endsOn} : ordre de jeu et résultats en direct`}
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
            {t ? `${t.clubName} · DU ${t.startsOn} AU ${t.endsOn} · CODE ${t.code}` : 'PADEL JA'}
          </Text>
          <Text style={styles.title}>{t?.name ?? (error ? 'Tournoi introuvable' : '…')}</Text>
          {t?.status === 'REGISTRATION_OPEN' ? (
            <Link
              href={{ pathname: '/inscription/[code]', params: { code: t.code } }}
              style={styles.register}
            >
              S’inscrire en ligne →
            </Link>
          ) : null}
          {t?.status === 'FINISHED' || t?.status === 'EXPORTED' ? (
            <Link
              href={{ pathname: '/podium/[code]', params: { code: t.code } }}
              style={styles.register}
            >
              Podium à partager →
            </Link>
          ) : null}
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
              <Text style={[styles.tabText, tab === x && styles.tabTextOn]}>{x}</Text>
            </Pressable>
          ))}
        </View>

        {view && tab !== 'Photos' ? (
          <ShareButton
            code={view.tournament.code}
            kind={tab === 'Ordre de jeu' ? 'schedule' : tab === 'Tableaux' ? 'draw' : 'pools'}
            eventId={
              tab === 'Ordre de jeu'
                ? undefined
                : view.events.find((e) => (tab === 'Tableaux' ? e.draw : e.pools))?.id
            }
          />
        ) : null}
        {tab === 'Ordre de jeu'
          ? view?.matches.map((m) => (
              <View key={m.id} style={styles.row}>
                <Text style={styles.time}>{hour(m.scheduledAt)}</Text>
                <View style={styles.grow}>
                  <Text style={styles.label}>
                    {m.teamA ?? 'à venir'} — {m.teamB ?? 'à venir'}
                  </Text>
                  <Text style={styles.meta}>
                    {m.court ?? 'piste à définir'} · {m.eventLabel} · {m.label}
                  </Text>
                </View>
                {STATUS[m.status] ? <Text style={styles.badge}>{STATUS[m.status]}</Text> : null}
              </View>
            ))
          : null}

        {tab === 'Tableaux'
          ? view?.events.map((e) => (
              <View key={e.id} style={styles.block}>
                <Text style={styles.section}>{e.label}</Text>
                {!e.draw ? <Text style={styles.meta}>Tableau pas encore publié</Text> : null}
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
                      {m.status === 'IN_PROGRESS' ? 'EN COURS' : ''}
                    </Text>
                  </View>
                ))}
              </View>
            ))
          : null}

        {tab === 'Poules'
          ? view?.events.map((e) =>
              e.pools?.pools.map((p) => {
                const name = new Map(p.teams.map((x) => [x.teamId, x.label]))
                return (
                  <View key={`${e.id}${p.name}`} style={styles.block}>
                    <Text style={styles.section}>
                      {e.label} · Poule {p.name}
                    </Text>
                    {p.standings.map((s) => (
                      <View key={s.teamId} style={styles.row}>
                        <Text style={styles.time}>{s.rank}</Text>
                        <Text style={[styles.label, styles.grow]}>{name.get(s.teamId)}</Text>
                        <Text style={styles.score}>
                          {s.points} pts · {s.won}/{s.played}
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
        {tab === 'Poules' && view && !view.events.some((e) => e.pools) ? (
          <Text style={styles.meta}>Pas de poules dans ce tournoi</Text>
        ) : null}
        {tab === 'Photos' && t ? <PhotoGallery code={t.code} tournamentId={t.id} /> : null}
        <PoweredBy brand={view?.brand} />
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
