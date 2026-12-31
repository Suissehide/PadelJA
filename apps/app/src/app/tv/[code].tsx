import {
  ClubLogo,
  CourtTV,
  colors,
  fonts,
  HeaderTV,
  NextTV,
  SponsorTV,
} from '@padelja/design-system'
import type { PublicLive, TV_VIEWS } from '@padelja/shared'
import { useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Image, Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { CourtMap } from '@/components/CourtMap'
import { MessageBanner } from '@/components/MessageBanner'
import { api } from '@/lib/api'
import { API_URL } from '@/lib/auth'
import { hourMinute, useT } from '@/lib/i18n'
import { useLive } from '@/lib/live'

type TvView = (typeof TV_VIEWS)[number]
/** Offre de base : un seul canal, rotation pistes et à suivre (côte à côte) → classements toutes les 15 s. */
const BASE = { views: ['COURTS', 'RESULTS'] as TvView[], rotateSec: 15 }
const score = (s: { a: number; b: number }[] | null) =>
  s ? s.map((x) => `${x.a}-${x.b}`).join('  ') : ''

/**
 * Mode TV (/tv/CODE) : plein écran pour l'écran du club, lisible à 10 m (texte ≥ 48 px en 1080p).
 * Rotation pistes → à suivre → classements, direct par le canal public, écran maintenu allumé.
 * Club Pro (PJA-71) : /tv/CODE?canal=<id> affiche les vues de ce canal, aux couleurs du club, avec les sponsors.
 */
export default function TvScreen() {
  const t = useT()
  const hour = (iso: string | null) => (iso ? hourMinute(t, iso) : '--:--')
  const { code, canal, vue } = useLocalSearchParams<{
    code: string
    canal?: string
    vue?: string
  }>()
  const [view, setView] = useState<PublicLive | null>(null)
  const [i, setI] = useState(0)
  const [s, setS] = useState(0)
  const { height } = useWindowDimensions()
  const tv = view?.tv ?? null
  const channel = tv?.config.channels.find((c) => c.id === canal) ?? tv?.config.channels[0]
  // Offre de base : le plan s'ajoute à la rotation dès que des pistes y sont placées (PJA-105)
  const baseViews: TvView[] = view?.courtMap?.length ? ['COURTS', 'MAP', 'RESULTS'] : BASE.views
  const views = (channel?.views ?? baseViews).filter(
    (v) =>
      (v !== 'SPONSORS' || tv?.config.sponsors.length) && (v !== 'MAP' || view?.courtMap?.length),
  )
  const sponsors = tv?.config.sponsors ?? []
  const drawLive = view?.events.find(
    (e) => e.draw?.reveal && e.draw.reveal.shown < e.draw.reveal.total,
  )
  // ?vue=RESULTS fige une vue (écran dédié aux classements, vérification)
  const current: TvView =
    views.find((v) => v === vue) ?? views[i % Math.max(views.length, 1)] ?? 'COURTS'
  const sponsor = sponsors[s % Math.max(sponsors.length, 1)]
  const tournamentCode = view?.tournament.code

  const load = useCallback(async () => {
    const res = await api.GET('/public/tournaments/{code}/live', {
      params: { path: { code: code.toUpperCase() } },
    })
    if (res.data) setView(res.data)
  }, [code])
  useEffect(() => {
    load()
    // Reprise après coupure : la vue est redemandée toutes les 30 s, en plus du direct
    const refresh = setInterval(load, 30_000)
    return () => clearInterval(refresh)
  }, [load])
  // Rotation : durée du canal, ou durée propre à chaque sponsor ; tous les sponsors défilent avant la vue suivante
  useEffect(() => {
    const ms =
      (current === 'SPONSORS' && sponsor
        ? sponsor.seconds
        : (channel?.rotateSec ?? BASE.rotateSec)) * 1000
    const timer = setTimeout(() => {
      // Audience (PJA-106) : temps d'affichage du sponsor qui vient de passer
      if (current === 'SPONSORS' && sponsor && tournamentCode)
        api.POST('/public/tournaments/{code}/audience', {
          params: { path: { code: tournamentCode } },
          body: { kind: 'tv', sponsor: sponsor.name, seconds: sponsor.seconds },
        })
      if (current === 'SPONSORS' && (s + 1) % sponsors.length !== 0) return setS(s + 1)
      if (current === 'SPONSORS') setS(s + 1)
      setI(i + 1)
    }, ms)
    return () => clearTimeout(timer)
  }, [current, sponsor, channel, i, s, sponsors.length, tournamentCode])
  useLive(view?.tournament.id, 'public', load)

  // Écran allumé (navigateur de TV, PC branché) ; redemandé quand l'onglet revient au premier plan
  useEffect(() => {
    if (Platform.OS !== 'web' || !('wakeLock' in navigator)) return
    const lock = () => navigator.wakeLock.request('screen').catch(() => {})
    lock()
    document.addEventListener('visibilitychange', lock)
    return () => document.removeEventListener('visibilitychange', lock)
  }, [])

  if (!view) return <View style={styles.page} />
  const playing = new Map(
    view.matches.filter((m) => m.status === 'IN_PROGRESS').map((m) => [m.court, m]),
  )
  const next = view.matches
    .filter((m) => ['PENDING', 'READY', 'CALLED'].includes(m.status) && m.teamA && m.teamB)
    .slice(0, 6)
  const results = view.events.flatMap((e) => [
    ...(e.pools?.pools ?? []).map((p) => ({
      title: t('public.pool', { event: t.label(e.label), name: p.name }),
      lines: p.standings.map(
        (s) => `${s.rank}. ${p.teams.find((x) => x.teamId === s.teamId)?.label}  ${s.points} pts`,
      ),
    })),
    ...(e.draw
      ? [
          {
            title: `${t.label(e.label)} · ${t('public.tab.draws')}`,
            lines: e.draw.matches
              .filter((m) => m.score || m.walkover)
              .slice(-6)
              .map((m) => {
                const won = m.winnerId === m.teamAId
                return `${t('tv.beats', {
                  winner: (won ? m.teamA : m.teamB) ?? '?',
                  loser: (won ? m.teamB : m.teamA) ?? '?',
                })}  ${m.walkover ? 'W.O.' : score(m.score)}`
              }),
          },
        ]
      : []),
  ])
  const block = results[Math.floor(i / Math.max(views.length, 1)) % Math.max(results.length, 1)]
  const central = tv?.centralCourt ?? view.courts[0] ?? null
  const onCentral = view.matches.filter(
    (m) => m.court === central && m.status !== 'FINISHED' && m.status !== 'WALKOVER',
  )

  const k = height / 720
  const z = (n: number) => Math.round(n * k)
  const ink = tv?.color ?? colors.piste
  const nowText = hourMinute(t, new Date())
  const short = (c: string) => c.replace(/^piste\s*/i, 'P')
  const pro = !!tv
  const standings = view.events.filter((e) => e.pools)
  const poolEvent =
    standings[Math.floor(i / Math.max(views.length, 1)) % Math.max(standings.length, 1)]

  const courtsPanel = (
    <View style={[styles.half, { backgroundColor: ink, padding: z(32), gap: z(10) }]}>
      <Text style={[styles.kick, { fontSize: z(13), color: colors.blanc }]}>
        {t('tv.playing')} · {nowText}
      </Text>
      {view.courts.map((c) => {
        const m = playing.get(c)
        return (
          <CourtTV
            key={c}
            court={short(c)}
            teamA={m?.teamA}
            teamB={m?.teamB}
            recalled={m?.recalled}
            color={ink}
            scale={k}
          />
        )
      })}
    </View>
  )
  const nextPanel = (
    <View style={[styles.half, { backgroundColor: colors.papier, padding: z(32) }]}>
      <Text
        style={[
          styles.display,
          styles.ink,
          { fontSize: z(96), lineHeight: z(100), borderBottomWidth: z(4), paddingBottom: z(6) },
        ]}
      >
        {t('tv.next')}
      </Text>
      {next.length ? null : (
        <Text style={[styles.kick, { fontSize: z(16), marginTop: z(16) }]}>{t('tv.noNext')}</Text>
      )}
      {next.slice(0, 5).map((m) => (
        <NextTV
          key={m.id}
          time={hour(m.scheduledAt)}
          info={[m.court && short(m.court), t.label(m.eventLabel), t.label(m.label)]
            .filter(Boolean)
            .join(' · ')}
          teamA={m.teamA}
          teamB={m.teamB}
          scale={k}
        />
      ))}
    </View>
  )

  return (
    <View style={styles.page}>
      {pro ? (
        <HeaderTV
          color={ink}
          scale={k}
          tournament={view.tournament.name}
          club={view.tournament.clubName}
          info={`${channel?.name ?? ''} · ${nowText}`}
          logo={
            <ClubLogo name={view.tournament.clubName} image={tv?.logoUrl} inverse size={z(56)} />
          }
        />
      ) : null}
      {view.messages?.[0] ? <MessageBanner message={view.messages[0]} scale={k} /> : null}
      <View style={styles.body}>
        {drawLive?.draw?.reveal ? (
          // Tirage en direct (PJA-90) : prend l'écran tant que le JAP révèle les paires
          <>
            <View
              style={[
                styles.half,
                { backgroundColor: colors.encre, padding: z(32), justifyContent: 'space-between' },
              ]}
            >
              <Text style={[styles.kick, { fontSize: z(13), color: colors.blanc }]}>
                {t('tv.liveDraw')} · {t.label(drawLive.label).toUpperCase()} ·{' '}
                {drawLive.draw.reveal.shown} / {drawLive.draw.reveal.total}
              </Text>
              <View>
                <Text
                  style={[
                    styles.display,
                    { fontSize: z(52), lineHeight: z(56), color: colors.blanc },
                  ]}
                  numberOfLines={2}
                >
                  {drawLive.draw.reveal.teams.at(-1)?.label ?? t('tv.drawing')}
                </Text>
                {drawLive.draw.reveal.teams.at(-1) ? (
                  <Text
                    style={[
                      styles.display,
                      { fontSize: z(110), lineHeight: z(116), color: '#5AA6E6' },
                    ]}
                  >
                    {t('tv.slot', { n: drawLive.draw.reveal.teams.at(-1)?.slot ?? '' })}
                  </Text>
                ) : null}
              </View>
              <Text style={[styles.kick, { fontSize: z(12), color: colors.blanc }]}>
                {t('tv.seed', { seed: drawLive.draw.seed ?? '' })}
              </Text>
            </View>
            <View style={[styles.half, { backgroundColor: ink, padding: z(24), gap: z(6) }]}>
              {drawLive.draw.reveal.teams
                .slice(-12)
                .reverse()
                .map((team, n) => (
                  <View
                    key={team.teamId}
                    style={[styles.slot, { padding: z(8) }, n === 0 && styles.slotOn]}
                  >
                    <Text
                      style={[
                        styles.display,
                        { fontSize: z(20), color: n === 0 ? colors.piste : colors.blanc },
                      ]}
                      numberOfLines={1}
                    >
                      {team.slot} · {team.label}
                    </Text>
                  </View>
                ))}
            </View>
          </>
        ) : current === 'SPONSORS' && sponsor ? (
          <View style={styles.sponsor}>
            <Image
              source={{ uri: sponsor.logoUrl }}
              style={styles.sponsorLogo}
              resizeMode="contain"
            />
            <Text style={[styles.display, { fontSize: z(48), color: colors.papier }]}>
              {sponsor.name}
            </Text>
          </View>
        ) : current === 'MAP' ? (
          <CourtMap view={view} />
        ) : current === 'RESULTS' ? (
          <View style={[styles.full, { padding: z(24) }]}>
            <Text
              style={[
                styles.display,
                styles.ink,
                {
                  fontSize: z(52),
                  lineHeight: z(56),
                  borderBottomWidth: z(4),
                  paddingBottom: z(4),
                },
              ]}
            >
              {poolEvent
                ? t('tv.standings', { event: t.label(poolEvent.label) })
                : block
                  ? t('tv.results', { event: block.title })
                  : t('tv.standingsSoon')}
            </Text>
            {poolEvent?.pools ? (
              <View style={[styles.pools, { gap: z(28), marginTop: z(16) }]}>
                {poolEvent.pools.pools.map((p) => (
                  <View key={p.name} style={styles.pool}>
                    <Text
                      style={[
                        styles.display,
                        styles.ink,
                        { fontSize: z(28), borderBottomWidth: z(2), paddingBottom: z(2) },
                      ]}
                    >
                      {t('label.pool', { name: p.name }).toUpperCase()}
                    </Text>
                    {p.standings.map((st) => (
                      <View
                        key={st.teamId}
                        style={[styles.standing, { paddingVertical: z(4), gap: z(16) }]}
                      >
                        <Text
                          style={[
                            styles.display,
                            { fontSize: z(20), color: colors.piste, width: z(20) },
                          ]}
                        >
                          {st.rank}
                        </Text>
                        <Text
                          style={[
                            styles.display,
                            styles.grow,
                            { fontSize: z(20), color: st.rank <= 2 ? colors.piste : colors.encre },
                          ]}
                          numberOfLines={1}
                        >
                          {p.teams.find((x) => x.teamId === st.teamId)?.label}
                        </Text>
                        <Text style={[styles.display, styles.ink, { fontSize: z(20) }]}>
                          {st.won}
                        </Text>
                        <Text
                          style={[
                            styles.kick,
                            { fontSize: z(13), width: z(44), textAlign: 'right' },
                          ]}
                        >
                          {st.setDiff > 0 ? `+${st.setDiff}` : st.setDiff}
                        </Text>
                      </View>
                    ))}
                  </View>
                ))}
              </View>
            ) : (
              block?.lines.map((l) => (
                <Text
                  key={l}
                  style={[styles.display, styles.ink, { fontSize: z(24) }]}
                  numberOfLines={1}
                >
                  {l}
                </Text>
              ))
            )}
          </View>
        ) : current === 'CENTRAL' ? (
          <View style={[styles.full, { padding: z(32), gap: z(8) }]}>
            <Text style={[styles.display, { fontSize: z(96), color: ink }]}>
              {central ? short(central) : ''}
            </Text>
            {onCentral[0] ? (
              <>
                <Text style={[styles.kick, { fontSize: z(14) }]}>
                  {onCentral[0].status === 'IN_PROGRESS'
                    ? `● ${t('tv.playing')}`
                    : hour(onCentral[0].scheduledAt)}{' '}
                  · {t.label(onCentral[0].eventLabel)} · {t.label(onCentral[0].label)}
                </Text>
                <Text style={[styles.display, styles.ink, { fontSize: z(52) }]}>
                  {onCentral[0].teamA ?? '?'}
                </Text>
                <Text style={[styles.display, { fontSize: z(52), color: colors.grisTexte }]}>
                  {onCentral[0].teamB ?? '?'}
                </Text>
              </>
            ) : (
              <Text style={[styles.display, styles.ink, { fontSize: z(40) }]}>
                {t('tv.noMatch')}
              </Text>
            )}
          </View>
        ) : (
          <>
            {courtsPanel}
            {nextPanel}
          </>
        )}
      </View>
      {pro && sponsors.length ? (
        <SponsorTV name={sponsor?.name ?? ''} text="Padel JA" scale={k} />
      ) : (
        <View style={[styles.footer, { height: z(56), paddingHorizontal: z(20) }]}>
          <Text style={[styles.kick, styles.grow, { fontSize: z(14), color: colors.blanc }]}>
            {view.tournament.name.toUpperCase()} · {t('tv.follow', { code: view.tournament.code })}
          </Text>
          <Image
            source={{ uri: `${API_URL}/public/tournaments/${view.tournament.code}/qr.png` }}
            style={{ width: z(48), height: z(48) }}
            accessibilityLabel={t('tv.qr')}
          />
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.encre, padding: 12, gap: 0 },
  body: { flex: 1, flexDirection: 'row' },
  half: { flex: 1 },
  full: { flex: 1, backgroundColor: colors.papier },
  grow: { flex: 1 },
  display: { fontFamily: fonts.display, textTransform: 'uppercase' },
  ink: { color: colors.encre, borderColor: colors.encre },
  kick: { fontFamily: fonts.monoBold, color: colors.grisTexte },
  slot: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.7)' },
  slotOn: { backgroundColor: colors.blanc },
  pools: { flexDirection: 'row', flexWrap: 'wrap' },
  pool: { width: '47%' },
  standing: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderColor: colors.encre,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    backgroundColor: colors.encre,
  },
  sponsor: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 32 },
  sponsorLogo: { width: '60%', height: '60%' },
})
