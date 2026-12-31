import {
  BottomNav,
  Choices,
  colors,
  fonts,
  Kicker,
  MatchLine,
  Meta,
  PoolGrid,
  QrCard,
  StandingRow,
} from '@padelja/design-system'
import type { MessageKey, PublicLive } from '@padelja/shared'
import { type Href, Link, router, useLocalSearchParams } from 'expo-router'
import Head from 'expo-router/head'
import { useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ClubBrandBar, PoweredBy } from '@/components/ClubBrand'
import { PlanBoard } from '@/components/ClubPlan'
import { liveCourts } from '@/components/CourtMap'
import { desk } from '@/components/Desk'
import { DrawBracket } from '@/components/DrawBracket'
import { LanguagePicker } from '@/components/LanguagePicker'
import { MessageBanner } from '@/components/MessageBanner'
import { PhotoGallery } from '@/components/PhotoGallery'
import {
  PUBLIC_TABS,
  PublicBand,
  type PublicTab,
  postponedLine,
  usePublicLive,
} from '@/components/PublicBand'
import { isBefore, PublicBefore, PublicSoon } from '@/components/PublicBefore'
import { ShareButton } from '@/components/ShareButton'
import { SponsorStrip } from '@/components/SponsorStrip'
import { TournamentGone, useTournamentGone } from '@/components/TournamentGone'
import { useDesktop } from '@/components/WebShell'
import { API_URL } from '@/lib/auth'
import { hourMinute, publicDay, useT } from '@/lib/i18n'
import { lineStatus, shortCourt } from '@/lib/matches'
import { crossScore } from '@/lib/pools'
import { SITE_URL } from '@/lib/site'

const TABS = ['live', 'schedule', 'pools', 'draws', 'photos'] as const
const STATUS: Record<string, MessageKey> = {
  IN_PROGRESS: 'public.status.inProgress',
  FINISHED: 'public.status.finished',
}
const score = (s: { a: number; b: number }[] | null) =>
  s ? s.map((x) => `${x.a}-${x.b}`).join(' ') : ''

/** Page publique du tournoi (/t/CODE), sans compte : ordre de jeu, tableaux, poules, résultats en direct. */
export default function PublicTournamentScreen() {
  const { code, tab: initial } = useLocalSearchParams<{ code: string; tab?: PublicTab }>()
  const { view, error } = usePublicLive(code)
  const [mapWidth, setMapWidth] = useState(0)
  const [tab, setTab] = useState<PublicTab>(
    initial && PUBLIC_TABS.includes(initial) ? initial : 'live',
  )
  const desktop = useDesktop()
  const tr = useT()
  const hour = (iso: string | null) =>
    iso
      ? tr.date(iso, { weekday: 'short', hour: '2-digit', minute: '2-digit' })
      : tr('public.timeTbd')

  const t = view?.tournament
  // Avant le premier match : « Avant le tournoi », Poules et Photos masqués s'ils sont vides
  const before = view ? isBefore(view) : false
  const tabs = TABS.filter(
    (x) => !before || (x !== 'photos' && (x !== 'pools' || !!view?.events.some((e) => e.pools))),
  )
  const tabLabel = (x: PublicTab) =>
    before && x === 'live' ? tr('public.tab.before') : tr(`public.tab.${x}`)
  const gone = useTournamentGone(code, !view && !!error)
  if (gone) return <TournamentGone gone={gone} />
  return (
    <SafeAreaView style={styles.page}>
      {t ? (
        <Head>
          <title>{tr('t.padelJa', { name: t.name, clubName: t.clubName })}</title>
          <meta property="og:title" content={t.name} />
          <meta
            property="og:description"
            content={tr('public.ogDescription', {
              club: t.clubName,
              from: publicDay(tr, t.startsOn),
              to: publicDay(tr, t.endsOn),
            })}
          />
          <meta
            property="og:image"
            content={`${API_URL}/public/tournaments/${t.code}/share.png?kind=schedule`}
          />
          <meta name="twitter:card" content="summary_large_image" />
        </Head>
      ) : null}
      {desktop && view ? (
        <PublicDesk view={view} tab={tab} setTab={setTab} />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <ClubBrandBar brand={view?.brand} />
          <View style={[styles.header, { backgroundColor: view?.brand?.color ?? colors.piste }]}>
            <Text style={styles.kicker}>
              {t
                ? tr('public.kicker', {
                    club: t.clubName,
                    from: publicDay(tr, t.startsOn),
                    to: publicDay(tr, t.endsOn),
                    code: t.code,
                  }).toUpperCase()
                : tr('ja.padelJa')}
            </Text>
            <Text style={styles.title}>{t?.name ?? (error ? tr('public.notFound') : '…')}</Text>
            {view ? (
              <Text style={styles.info}>
                {view.events.map((e) => tr.label(e.label)).join(' · ')} ·{' '}
                {tr('public.played', {
                  done: view.matches.filter(
                    (m) => m.status === 'FINISHED' || m.status === 'WALKOVER',
                  ).length,
                  total: view.matches.length,
                })}
              </Text>
            ) : null}
            {t && postponedLine(tr, t) ? (
              <Text style={styles.info}>{postponedLine(tr, t)}</Text>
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
          {view?.messages?.map((m) => (
            <MessageBanner key={m.id} message={m} />
          ))}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={styles.tabs}>
            <BottomNav
              items={tabs.map(tabLabel)}
              active={tabLabel(tab)}
              onSelect={(label) => {
                const x = tabs.find((t) => tabLabel(t) === label)
                if (x) setTab(x)
              }}
            />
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
          {tab === 'live' && before && view ? <PublicBefore view={view} desktop={false} /> : null}
          {tab === 'live' && !before && view?.courtMap?.length ? (
            <View
              style={[styles.block, styles.mapBlock]}
              onLayout={(e) => setMapWidth(e.nativeEvent.layout.width)}
            >
              <Kicker>{tr('public.clubMap').toUpperCase()}</Kicker>
              {mapWidth ? (
                <PlanBoard courts={liveCourts(view)} items={view.mapItems ?? []} width={mapWidth} />
              ) : null}
            </View>
          ) : null}
          {tab === 'live' && !before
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
                      <Meta style={live && styles.liveText}>
                        {live
                          ? `● ${tr('public.status.inProgress')}`
                          : m
                            ? `${tr('public.next')} · ${hour(m.scheduledAt)}`
                            : tr('public.courtFree')}
                        {m ? ` · ${tr.label(m.eventLabel)} · ${tr.label(m.label)}` : ''}
                      </Meta>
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
          {tab === 'schedule' && view && before && !view.matches.some((m) => m.teamA && m.teamB) ? (
            <PublicSoon kind="schedule" view={view} />
          ) : null}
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
                    <Meta>
                      {tr.label(m.eventLabel)} · {tr.label(m.label)}
                    </Meta>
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

          {tab === 'draws' && view && !view.events.some((e) => e.draw) ? (
            <PublicSoon kind="draw" view={view} />
          ) : null}
          {tab === 'draws' && view?.events.some((e) => e.draw)
            ? view?.events.map((e) => (
                <View key={e.id} style={styles.block}>
                  <Text style={styles.section}>{tr.label(e.label)}</Text>
                  {!e.draw ? <Meta>{tr('public.drawNotPublished')}</Meta> : null}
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
                        <Meta>{tr.label(m.label)}</Meta>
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
                        {tr('public.pool', { event: tr.label(e.label), name: p.name })}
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
                          <Meta key={m.id}>
                            {name.get(m.teamAId)} — {name.get(m.teamBId)} :{' '}
                            {m.walkover ? 'W.O.' : score(m.score)}
                          </Meta>
                        ))}
                    </View>
                  )
                }),
              )
            : null}
          {tab === 'pools' && view && !view.events.some((e) => e.pools) ? (
            <Meta>{tr('public.noPools')}</Meta>
          ) : null}
          {tab === 'photos' && t ? <PhotoGallery code={t.code} tournamentId={t.id} /> : null}
          {view ? <SponsorStrip code={view.tournament.code} tv={view.tv} /> : null}
          <PoweredBy brand={view?.brand} />
          <LanguagePicker />
        </ScrollView>
      )}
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
  tabs: { marginTop: -12 },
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
  block: { gap: 4, marginHorizontal: 20 },
  mapBlock: { gap: 10, marginBottom: 12 },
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
  deskPage: { flexGrow: 1 },
  deskMain: { padding: 32, gap: 0 },
  deskGap: { marginTop: 28 },
  promo: { flexDirection: 'row', gap: 16, backgroundColor: colors.encre, padding: 20 },
  promoTitle: {
    fontFamily: fonts.display,
    fontSize: 26,
    lineHeight: 28,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  promoText: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.blanc, marginTop: 8 },
  poolGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 28, padding: 32 },
  poolCol: { width: '48%', minWidth: 420, flexGrow: 1 },
  eventBar: { padding: 32, paddingVertical: 16, borderBottomWidth: 1.5, borderColor: colors.encre },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte, marginHorizontal: 20 },
})

type Match = PublicLive['matches'][number]

/** Ligne de match du direct et de l'ordre de jeu (PJ-Ligne-Match). */
function Line({ m, now }: { m: Match; now: number }) {
  const tr = useT()
  const s = lineStatus(m, now)
  return (
    <MatchLine
      time={m.scheduledAt ? hourMinute(tr, m.scheduledAt) : '—'}
      court={m.court ? shortCourt(m.court) : undefined}
      teamA={m.teamA ?? tr('public.teamTbd')}
      teamB={m.teamB ?? tr('public.teamTbd')}
      event={`${tr.label(m.eventLabel)} · ${tr.label(m.label)}`}
      status={s.status}
      statusLabel={s.label}
    />
  )
}

/** Page du tournoi sur ordinateur (maquettes Web · Joueur J1, J2, J3) : bandeau, onglets, colonnes. */
function PublicDesk({
  view,
  tab,
  setTab,
}: {
  view: PublicLive
  tab: PublicTab
  setTab: (t: PublicTab) => void
}) {
  const tr = useT()
  const now = Date.now()
  const drawEvents = view.events.filter((e) => e.draw)
  const [eventId, setEventId] = useState<string | null>(null)
  const drawEvent = drawEvents.find((e) => e.id === eventId) ?? drawEvents[0]
  const playing = view.matches.filter((m) => m.status === 'IN_PROGRESS')
  const next = view.matches
    .filter((m) => ['PENDING', 'READY', 'CALLED'].includes(m.status) && m.teamA && m.teamB)
    .sort((a, b) => (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? ''))
    .slice(0, 6)
  return (
    <ScrollView contentContainerStyle={styles.deskPage}>
      <PublicBand
        view={view}
        tab={tab}
        onTab={(x) =>
          x === 'results'
            ? router.push({ pathname: '/podium/[code]', params: { code: view.tournament.code } })
            : setTab(x)
        }
      />
      {view.messages?.map((m) => (
        <MessageBanner key={m.id} message={m} />
      ))}
      {tab === 'live' && isBefore(view) ? <PublicBefore view={view} desktop /> : null}
      {tab === 'live' && !isBefore(view) ? (
        <View style={desk.columns}>
          <View style={[desk.main, styles.deskMain]}>
            <Text style={desk.h2}>{tr('public.status.inProgress')}</Text>
            {playing.length ? (
              playing.map((m) => <Line key={m.id} m={m} now={now} />)
            ) : (
              <Meta>{tr('public.noneLive')}</Meta>
            )}
            <Text style={[desk.h2, styles.deskGap]}>{tr('public.next')}</Text>
            {next.map((m) => (
              <Line key={m.id} m={m} now={now} />
            ))}
          </View>
          <View style={desk.side}>
            <View style={styles.promo}>
              <QrCard
                uri={`${API_URL}/public/tournaments/${view.tournament.code}/qr.png`}
                label={tr('common.tournamentPage')}
              />
              <View style={styles.grow}>
                <Text style={styles.promoTitle}>{tr('public.followPhone')}</Text>
                <Text style={styles.promoText}>{tr('public.followPhoneHint')}</Text>
              </View>
            </View>
            <SponsorStrip code={view.tournament.code} tv={view.tv} />
          </View>
        </View>
      ) : null}
      {tab === 'schedule' && !view.matches.some((m) => m.teamA && m.teamB) ? (
        <PublicSoon kind="schedule" view={view} />
      ) : null}
      {tab === 'schedule' && view.matches.some((m) => m.teamA && m.teamB) ? (
        <View style={styles.deskMain}>
          {view.matches.map((m) => (
            <Line key={m.id} m={m} now={now} />
          ))}
        </View>
      ) : null}
      {tab === 'pools' ? (
        <View style={styles.poolGrid}>
          {view.events.flatMap((e) =>
            (e.pools?.pools ?? []).map((p) => {
              const name = new Map(p.teams.map((x) => [x.teamId, x.label]))
              return (
                <View key={`${e.id}${p.name}`} style={styles.poolCol}>
                  <PoolGrid
                    title={tr('label.pool', { name: p.name })}
                    info={tr.label(e.label)}
                    teams={p.standings.map((st) => ({
                      id: st.teamId,
                      label: name.get(st.teamId) ?? '',
                    }))}
                    result={(r, c) => crossScore(p, r, c)}
                  />
                  {p.standings.map((st, i) => (
                    <StandingRow
                      key={st.teamId}
                      rank={st.rank}
                      team={name.get(st.teamId) ?? ''}
                      won={st.won}
                      lost={st.played - st.won}
                      sets={st.setDiff > 0 ? `+${st.setDiff}` : String(st.setDiff)}
                      games={st.gameDiff > 0 ? `+${st.gameDiff}` : String(st.gameDiff)}
                      qualified={i < 2 && st.played > 0}
                    />
                  ))}
                </View>
              )
            }),
          )}
          {!view.events.some((e) => e.pools) ? <Meta>{tr('public.noPools')}</Meta> : null}
        </View>
      ) : null}
      {tab === 'draws' && !drawEvents.length ? <PublicSoon kind="draw" view={view} /> : null}
      {tab === 'draws' && drawEvents.length ? (
        <View>
          <View style={styles.eventBar}>
            {drawEvents.length ? (
              <Choices
                options={drawEvents.map((e) => ({ value: e.id, label: tr.label(e.label) }))}
                value={drawEvent?.id ?? null}
                onChange={setEventId}
              />
            ) : (
              <Meta>{tr('public.drawNotPublished')}</Meta>
            )}
          </View>
          {drawEvent?.draw ? <DrawBracket matches={drawEvent.draw.matches} /> : null}
        </View>
      ) : null}
      {tab === 'photos' ? (
        <View style={styles.deskMain}>
          <PhotoGallery code={view.tournament.code} tournamentId={view.tournament.id} />
        </View>
      ) : null}
    </ScrollView>
  )
}
