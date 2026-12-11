import { colors, fonts } from '@padelja/design-system'
import type { PublicLive, TV_VIEWS } from '@padelja/shared'
import { useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Image, Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { CourtMap } from '@/components/CourtMap'
import { api } from '@/lib/api'
import { API_URL } from '@/lib/auth'
import { useLive } from '@/lib/live'

type TvView = (typeof TV_VIEWS)[number]
/** Offre de base : un seul canal, rotation pistes et à suivre (côte à côte) → classements toutes les 15 s. */
const BASE = { views: ['COURTS', 'RESULTS'] as TvView[], rotateSec: 15 }
const hour = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Europe/Paris',
      })
    : '--:--'
const score = (s: { a: number; b: number }[] | null) =>
  s ? s.map((x) => `${x.a}-${x.b}`).join('  ') : ''

/**
 * Mode TV (/tv/CODE) : plein écran pour l'écran du club, lisible à 10 m (texte ≥ 48 px en 1080p).
 * Rotation pistes → à suivre → classements, direct par le canal public, écran maintenu allumé.
 * Club Pro (PJA-71) : /tv/CODE?canal=<id> affiche les vues de ce canal, aux couleurs du club, avec les sponsors.
 */
export default function TvScreen() {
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
      title: `${e.label} · Poule ${p.name}`,
      lines: p.standings.map(
        (s) => `${s.rank}. ${p.teams.find((t) => t.teamId === s.teamId)?.label}  ${s.points} pts`,
      ),
    })),
    ...(e.draw
      ? [
          {
            title: `${e.label} · Tableau`,
            lines: e.draw.matches
              .filter((m) => m.score || m.walkover)
              .slice(-6)
              .map((m) => {
                const won = m.winnerId === m.teamAId
                return `${won ? m.teamA : m.teamB} bat ${won ? m.teamB : m.teamA}  ${m.walkover ? 'W.O.' : score(m.score)}`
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
  const nowText = new Date().toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Paris',
  })
  const short = (c: string) => c.replace(/^piste\s*/i, 'P')
  const pro = !!tv
  const standings = view.events.filter((e) => e.pools)
  const poolEvent =
    standings[Math.floor(i / Math.max(views.length, 1)) % Math.max(standings.length, 1)]

  const courtsPanel = (
    <View style={[styles.half, { backgroundColor: ink, padding: z(32), gap: z(10) }]}>
      <Text style={[styles.kick, { fontSize: z(13), color: colors.blanc }]}>
        EN JEU · {nowText}
      </Text>
      {view.courts.map((c) => {
        const m = playing.get(c)
        return (
          <View key={c} style={[styles.courtRow, { paddingBottom: z(14), gap: z(28) }]}>
            <Text
              style={[
                styles.display,
                {
                  fontSize: z(short(c).length > 3 ? 30 : 88),
                  lineHeight: z(short(c).length > 3 ? 36 : 92),
                  width: z(130),
                  color: colors.blanc,
                },
              ]}
              numberOfLines={1}
            >
              {short(c)}
            </Text>
            <View style={styles.grow}>
              {m ? (
                <>
                  <Text
                    style={[styles.display, { fontSize: z(28), color: colors.blanc }]}
                    numberOfLines={1}
                  >
                    {m.teamA}
                  </Text>
                  <Text
                    style={[styles.display, { fontSize: z(28), color: colors.blanc }]}
                    numberOfLines={1}
                  >
                    {m.teamB}
                  </Text>
                </>
              ) : (
                <Text
                  style={[styles.display, { fontSize: z(28), color: colors.blanc, opacity: 0.6 }]}
                >
                  LIBRE
                </Text>
              )}
            </View>
            {m?.startedAt && Date.now() - Date.parse(m.startedAt) < 180 * 60_000 ? (
              <Text style={[styles.kick, { fontSize: z(14), color: colors.blanc }]}>
                {Math.max(0, Math.round((Date.now() - Date.parse(m.startedAt)) / 60_000))} MIN
              </Text>
            ) : null}
          </View>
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
        ENSUITE
      </Text>
      {next.length ? null : (
        <Text style={[styles.kick, { fontSize: z(16), marginTop: z(16) }]}>
          PAS DE MATCH À VENIR
        </Text>
      )}
      {next.slice(0, 5).map((m) => (
        <View key={m.id} style={[styles.nextRow, { paddingVertical: z(14), gap: z(28) }]}>
          <Text
            style={[
              styles.display,
              styles.ink,
              { fontSize: z(52), lineHeight: z(56), width: z(118) },
            ]}
          >
            {hour(m.scheduledAt)}
          </Text>
          <View style={styles.grow}>
            <Text style={[styles.kick, { fontSize: z(13), color: colors.piste }]}>
              {[m.court && short(m.court), m.eventLabel, m.label]
                .filter(Boolean)
                .join(' · ')
                .toUpperCase()}
            </Text>
            <Text style={[styles.display, styles.ink, { fontSize: z(26) }]} numberOfLines={1}>
              {m.teamA} × {m.teamB}
            </Text>
          </View>
        </View>
      ))}
    </View>
  )

  return (
    <View style={styles.page}>
      {pro ? (
        <View
          style={[
            styles.proBar,
            { backgroundColor: ink, paddingHorizontal: z(24), height: z(64), gap: z(16) },
          ]}
        >
          {tv?.logoUrl ? (
            <Image
              source={{ uri: tv.logoUrl }}
              style={{ width: z(48), height: z(48) }}
              resizeMode="contain"
            />
          ) : null}
          <View style={styles.grow}>
            <Text
              style={[styles.display, { fontSize: z(28), color: colors.blanc }]}
              numberOfLines={1}
            >
              {view.tournament.name}
            </Text>
            <Text style={[styles.kick, { fontSize: z(10), color: colors.blanc }]}>
              {view.tournament.clubName.toUpperCase()}
            </Text>
          </View>
          <Text style={[styles.kick, { fontSize: z(13), color: colors.blanc }]}>
            {(channel?.name ?? '').toUpperCase()} · {nowText}
          </Text>
        </View>
      ) : null}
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
                TIRAGE EN DIRECT · {drawLive.label.toUpperCase()} · {drawLive.draw.reveal.shown} /{' '}
                {drawLive.draw.reveal.total}
              </Text>
              <View>
                <Text
                  style={[
                    styles.display,
                    { fontSize: z(52), lineHeight: z(56), color: colors.blanc },
                  ]}
                  numberOfLines={2}
                >
                  {drawLive.draw.reveal.teams.at(-1)?.label ?? 'Tirage en cours…'}
                </Text>
                {drawLive.draw.reveal.teams.at(-1) ? (
                  <Text
                    style={[
                      styles.display,
                      { fontSize: z(110), lineHeight: z(116), color: '#5AA6E6' },
                    ]}
                  >
                    PLACE {drawLive.draw.reveal.teams.at(-1)?.slot}
                  </Text>
                ) : null}
              </View>
              <Text style={[styles.kick, { fontSize: z(12), color: colors.blanc }]}>
                Graine {drawLive.draw.seed}
              </Text>
            </View>
            <View style={[styles.half, { backgroundColor: ink, padding: z(24), gap: z(6) }]}>
              {drawLive.draw.reveal.teams
                .slice(-12)
                .reverse()
                .map((t, n) => (
                  <View
                    key={t.teamId}
                    style={[styles.slot, { padding: z(8) }, n === 0 && styles.slotOn]}
                  >
                    <Text
                      style={[
                        styles.display,
                        { fontSize: z(20), color: n === 0 ? colors.piste : colors.blanc },
                      ]}
                      numberOfLines={1}
                    >
                      {t.slot} · {t.label}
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
                ? `CLASSEMENTS ${poolEvent.label}`
                : block
                  ? `RÉSULTATS · ${block.title}`
                  : 'CLASSEMENTS À VENIR'}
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
                      POULE {p.name}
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
                          {p.teams.find((t) => t.teamId === st.teamId)?.label}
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
                    ? '● EN JEU'
                    : hour(onCentral[0].scheduledAt)}{' '}
                  · {onCentral[0].eventLabel} · {onCentral[0].label}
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
                PAS DE MATCH PRÉVU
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
        <View style={[styles.footer, { height: z(40), paddingHorizontal: z(20) }]}>
          <Text style={[styles.kick, { fontSize: z(10), color: colors.blanc }]}>
            PARTENAIRE DU TOURNOI
          </Text>
          <Text style={[styles.display, { fontSize: z(22), color: colors.blanc }]}>
            {sponsor?.name}
          </Text>
          <Text style={[styles.kick, { fontSize: z(10), color: colors.blanc }]}>PADEL JA</Text>
        </View>
      ) : (
        <View style={[styles.footer, { height: z(56), paddingHorizontal: z(20) }]}>
          <Text style={[styles.kick, styles.grow, { fontSize: z(14), color: colors.blanc }]}>
            {view.tournament.name.toUpperCase()} · SUIS LE TOURNOI SUR TON TÉLÉPHONE : CODE{' '}
            {view.tournament.code}
          </Text>
          <Image
            source={{ uri: `${API_URL}/public/tournaments/${view.tournament.code}/qr.png` }}
            style={{ width: z(48), height: z(48) }}
            accessibilityLabel="QR vers la page publique du tournoi"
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
  courtRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderColor: 'rgba(255,255,255,0.7)',
  },
  nextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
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
  proBar: { flexDirection: 'row', alignItems: 'center' },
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
