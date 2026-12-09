import { colors, fonts } from '@padelja/design-system'
import { type PublicLive, TV_VIEW_LABELS, type TV_VIEWS } from '@padelja/shared'
import { useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Image, Platform, StyleSheet, Text, View } from 'react-native'
import { CourtMap } from '@/components/CourtMap'
import { api } from '@/lib/api'
import { API_URL } from '@/lib/auth'
import { useLive } from '@/lib/live'

type TvView = (typeof TV_VIEWS)[number]
/** Offre de base : un seul canal, rotation pistes → à suivre → classements toutes les 15 s. */
const BASE = { views: ['COURTS', 'NEXT', 'RESULTS'] as TvView[], rotateSec: 15 }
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
  const { code, canal } = useLocalSearchParams<{ code: string; canal?: string }>()
  const [view, setView] = useState<PublicLive | null>(null)
  const [i, setI] = useState(0)
  const [s, setS] = useState(0)
  const tv = view?.tv ?? null
  const channel = tv?.config.channels.find((c) => c.id === canal) ?? tv?.config.channels[0]
  // Offre de base : le plan s'ajoute à la rotation dès que des pistes y sont placées (PJA-105)
  const baseViews: TvView[] = view?.courtMap?.length
    ? ['COURTS', 'MAP', 'NEXT', 'RESULTS']
    : BASE.views
  const views = (channel?.views ?? baseViews).filter(
    (v) =>
      (v !== 'SPONSORS' || tv?.config.sponsors.length) && (v !== 'MAP' || view?.courtMap?.length),
  )
  const sponsors = tv?.config.sponsors ?? []
  const drawLive = view?.events.find(
    (e) => e.draw?.reveal && e.draw.reveal.shown < e.draw.reveal.total,
  )
  const current: TvView = views[i % Math.max(views.length, 1)] ?? 'COURTS'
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
  const accent = tv?.color ? { backgroundColor: tv.color } : null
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

  return (
    <View style={styles.page}>
      <View style={[styles.top, accent && styles.topColor, accent]}>
        {tv?.logoUrl ? (
          <Image source={{ uri: tv.logoUrl }} style={styles.logo} resizeMode="contain" />
        ) : null}
        <Text style={styles.brand} numberOfLines={1}>
          {view.tournament.name}
        </Text>
        <Text style={styles.view}>{drawLive ? 'Tirage au sort' : TV_VIEW_LABELS[current]}</Text>
      </View>
      {drawLive?.draw?.reveal ? (
        // Tirage en direct (PJA-90) : prend l'écran tant que le JAP révèle les paires
        <View style={styles.list}>
          <Text style={styles.small}>
            {drawLive.label} · {drawLive.draw.reveal.shown} / {drawLive.draw.reveal.total}
          </Text>
          <Text style={styles.central} numberOfLines={2}>
            {drawLive.draw.reveal.teams.at(-1)?.label ?? 'Tirage en cours…'}
          </Text>
          {drawLive.draw.reveal.teams.at(-1) ? (
            <Text style={styles.line}>Place {drawLive.draw.reveal.teams.at(-1)?.slot}</Text>
          ) : null}
          {drawLive.draw.reveal.teams
            .slice(-6, -1)
            .reverse()
            .map((t) => (
              <Text key={t.teamId} style={styles.small} numberOfLines={1}>
                Place {t.slot} · {t.label}
              </Text>
            ))}
          <Text style={styles.small}>Graine {drawLive.draw.seed}</Text>
        </View>
      ) : current === 'SPONSORS' && sponsor ? (
        <View style={styles.sponsor}>
          <Image
            source={{ uri: sponsor.logoUrl }}
            style={styles.sponsorLogo}
            resizeMode="contain"
          />
          <Text style={styles.line}>{sponsor.name}</Text>
        </View>
      ) : current === 'MAP' ? (
        <CourtMap view={view} />
      ) : current === 'CENTRAL' ? (
        <View style={styles.list}>
          <Text style={styles.courtName}>{central ?? ''}</Text>
          {onCentral[0] ? (
            <>
              <Text style={styles.central}>{onCentral[0].teamA ?? '?'}</Text>
              <Text style={styles.central}>{onCentral[0].teamB ?? '?'}</Text>
              <Text style={styles.small}>
                {onCentral[0].status === 'IN_PROGRESS'
                  ? 'EN COURS'
                  : hour(onCentral[0].scheduledAt)}{' '}
                · {onCentral[0].eventLabel} · {onCentral[0].label}
              </Text>
            </>
          ) : (
            <Text style={styles.line}>Pas de match prévu</Text>
          )}
          {onCentral.slice(1, 4).map((m) => (
            <Text key={m.id} style={styles.small} numberOfLines={1}>
              {hour(m.scheduledAt)} · {m.teamA} — {m.teamB}
            </Text>
          ))}
        </View>
      ) : current === 'COURTS' ? (
        <View style={styles.grid}>
          {view.courts.map((c) => {
            const m = playing.get(c)
            return (
              <View key={c} style={[styles.court, m ? styles.courtOn : null]}>
                <Text style={[styles.courtName, m ? styles.ink : null]}>{c}</Text>
                <Text style={[styles.line, m ? styles.ink : null]} numberOfLines={2}>
                  {m ? `${m.teamA}\n${m.teamB}` : 'Libre'}
                </Text>
                {m ? (
                  <Text style={styles.small}>
                    {m.eventLabel} · {m.label}
                    {m.startedAt
                      ? ` · ${Math.max(0, Math.round((Date.now() - Date.parse(m.startedAt)) / 60_000))} min`
                      : ''}
                  </Text>
                ) : null}
              </View>
            )
          })}
        </View>
      ) : current === 'NEXT' ? (
        <View style={styles.list}>
          {next.length ? null : <Text style={styles.line}>Pas de match à venir</Text>}
          {next.map((m) => (
            <View key={m.id} style={styles.row}>
              <Text style={styles.time}>{hour(m.scheduledAt)}</Text>
              <Text style={[styles.line, styles.grow]} numberOfLines={1}>
                {m.teamA} — {m.teamB}
              </Text>
              <Text style={styles.time}>{m.court ?? ''}</Text>
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.list}>
          <Text style={styles.view}>{block?.title ?? 'Classements à venir'}</Text>
          {block?.lines.map((l) => (
            <Text key={l} style={styles.line} numberOfLines={1}>
              {l}
            </Text>
          ))}
        </View>
      )}
      <View style={styles.footer}>
        <Text style={[styles.foot, styles.grow]}>
          Suis le tournoi sur ton téléphone : scanne le QR ou tape le code {view.tournament.code}
        </Text>
        <Image
          source={{ uri: `${API_URL}/public/tournaments/${view.tournament.code}/qr.png` }}
          style={styles.qr}
          accessibilityLabel="QR vers la page publique du tournoi"
        />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.encre, padding: 48, gap: 32 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 24 },
  topColor: { marginHorizontal: -48, marginTop: -48, paddingHorizontal: 48, paddingVertical: 24 },
  logo: { width: 120, height: 96 },
  sponsor: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 32 },
  sponsorLogo: { width: '60%', height: '60%' },
  central: {
    fontFamily: fonts.display,
    fontSize: 110,
    color: colors.papier,
    textTransform: 'uppercase',
  },
  brand: { flex: 1, fontFamily: fonts.display, fontSize: 96, color: colors.papier },
  view: {
    fontFamily: fonts.display,
    fontSize: 56,
    color: colors.papier,
    textTransform: 'uppercase',
  },
  grid: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 24 },
  court: {
    flexGrow: 1,
    flexBasis: '30%',
    minHeight: 220,
    borderWidth: 4,
    borderColor: colors.papier,
    padding: 24,
    gap: 8,
  },
  courtOn: { backgroundColor: colors.papier },
  courtName: { fontFamily: fonts.display, fontSize: 64, color: colors.papier },
  ink: { color: colors.encre },
  list: { flex: 1, gap: 20 },
  row: { flexDirection: 'row', alignItems: 'baseline', gap: 32 },
  grow: { flex: 1 },
  time: { fontFamily: fonts.monoBold, fontSize: 56, color: colors.papier },
  line: {
    fontFamily: fonts.monoMedium,
    fontSize: 52,
    color: colors.papier,
    textTransform: 'uppercase',
  },
  small: { fontFamily: fonts.mono, fontSize: 32, color: colors.grisTexte },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 24 },
  qr: { width: 140, height: 140 },
  foot: { fontFamily: fonts.monoBold, fontSize: 36, color: colors.papier },
})
