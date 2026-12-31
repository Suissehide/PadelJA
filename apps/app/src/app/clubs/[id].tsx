import {
  ArrowLeft,
  Button,
  ClubLogo,
  clubPalette,
  colors,
  focusRing,
  fonts,
  Icon,
  rules,
  ThemeProvider,
  useTheme,
} from '@padelja/design-system'
import type { PublicClub } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import Head from 'expo-router/head'
import { type ReactNode, useEffect, useState } from 'react'
import {
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { LanguagePicker } from '@/components/LanguagePicker'
import { useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { publicDay, useT } from '@/lib/i18n'
import { SITE_URL } from '@/lib/site'
import { useAccount } from '@/lib/space'

type Tournament = PublicClub['tournaments'][number]
type Hover = { hovered?: boolean; pressed: boolean }

/** Au-delà, les tournois passés se replient derrière « Voir les plus anciens ». */
const PAST_SHOWN = 6
/** Largeur à partir de laquelle la ligne d'un tournoi tient sur une seule rangée. */
const WIDE = 720

const live = (t: Tournament) => t.status === 'IN_PROGRESS'

/**
 * Page publique du club (PJA-72) : calendrier façon tableau d'affichage, aux couleurs du club.
 * Inscriptions ouvertes en tête, tournois groupés par mois, résultats des tournois joués. Sans compte.
 */
export default function PublicClubPage() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const tr = useT()
  const [c, setC] = useState<PublicClub | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api.GET('/public/clubs/{clubId}', { params: { path: { clubId: id } } }).then((res) => {
      if (res.data) {
        setC(res.data)
        setError(null)
      } else setError(errorMessage(res.error))
    })
  }, [id])

  return (
    <ThemeProvider club={c?.color}>
      {c ? (
        <Head>
          <title>{tr('club.public.metaTitle', { club: c.name })}</title>
          <meta
            name="description"
            content={tr('club.public.metaDescription', {
              club: c.city ? `${c.name} (${c.city})` : c.name,
            })}
          />
          <meta property="og:title" content={tr('club.public.metaTitle', { club: c.name })} />
        </Head>
      ) : null}
      <ClubPage club={c} error={error} />
    </ThemeProvider>
  )
}

function ClubPage({ club: c, error }: { club: PublicClub | null; error: string | null }) {
  const tr = useT()
  const p = useTheme()
  const { width } = useWindowDimensions()
  const wide = width >= WIDE
  const desktop = useDesktop()
  // Ouverte depuis l'espace club (JA) : la sortie y ramène
  const { id, depuis } = useLocalSearchParams<{ id: string; depuis?: string }>()
  const fromClub = depuis === 'club'
  const [allPast, setAllPast] = useState(false)

  const upcoming = (c?.tournaments.filter((t) => t.upcoming) ?? []).sort((a, b) =>
    a.startsOn.localeCompare(b.startsOn),
  )
  const past = (c?.tournaments.filter((t) => !t.upcoming) ?? []).sort((a, b) =>
    b.startsOn.localeCompare(a.startsOn),
  )
  const open = upcoming.filter((t) => t.registrationOpen).length
  const months = groupByMonth(upcoming, (iso) =>
    tr.date(iso, { month: 'long', year: 'numeric', timeZone: 'UTC' }),
  )
  const shownPast = allPast ? past : past.slice(0, PAST_SHOWN)
  // Aplat du club en version claire même le soir : le texte blanc y garde 4,5:1
  const accent = clubPalette(colors, c?.color).piste

  return (
    <SafeAreaView style={[styles.page, { backgroundColor: p.papier }]} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={[styles.hero, { backgroundColor: accent }]}>
          {/* Ordinateur : la barre joueur du haut permet d'en sortir ; téléphone : lien en tête */}
          {desktop ? null : <ExitLink clubId={fromClub ? id : undefined} />}
          <View style={[styles.wrap, styles.heroRow, !wide && styles.heroRowNarrow]}>
            {c ? <ClubLogo name={c.name} image={c.logoUrl} size={wide ? 96 : 64} inverse /> : null}
            <View style={styles.heroText}>
              <Text
                style={[styles.clubName, !wide && styles.clubNameNarrow]}
                accessibilityRole="header"
              >
                {c?.name ?? (error ? tr('club.public.notFound') : ' ')}
              </Text>
              {c && (c.city || c.address) ? (
                <Text style={styles.heroMeta}>
                  {[c.address, c.city].filter(Boolean).join(', ')}
                </Text>
              ) : null}
              {c && upcoming.length ? (
                <Text style={styles.heroLead}>
                  {open
                    ? tr(open > 1 ? 'club.public.openMany' : 'club.public.openOne', { n: open })
                    : tr(
                        upcoming.length > 1
                          ? 'club.public.upcomingMany'
                          : 'club.public.upcomingOne',
                        { n: upcoming.length },
                      )}
                </Text>
              ) : error ? (
                <Text style={styles.heroLead}>{error}</Text>
              ) : null}
            </View>
          </View>
        </View>

        {c ? (
          <View style={[styles.wrap, styles.body]}>
            <Section title={tr('club.public.calendar')}>
              {upcoming.length ? (
                months.map(([month, list]) => (
                  <View key={month} style={styles.month}>
                    <Text style={[styles.monthName, { color: p.grisTexte }]}>{month}</Text>
                    {list.map((t) => (
                      <FixtureRow key={t.code} t={t} wide={wide} accent={accent} />
                    ))}
                  </View>
                ))
              ) : (
                <Text style={[styles.empty, { color: p.grisTexte }]}>
                  {tr('club.public.empty', { club: c.name })}
                </Text>
              )}
            </Section>

            {past.length ? (
              <Section title={tr('club.public.results')}>
                {shownPast.map((t) => (
                  <PastRow key={t.code} t={t} wide={wide} />
                ))}
                {past.length > PAST_SHOWN ? (
                  <View style={styles.more}>
                    <Button
                      label={
                        allPast
                          ? tr('club.public.lessPast')
                          : tr('club.public.morePast', { n: past.length - PAST_SHOWN })
                      }
                      variant="discret"
                      onPress={() => setAllPast((v) => !v)}
                    />
                  </View>
                ) : null}
              </Section>
            ) : null}

            <LanguagePicker />
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  )
}

/**
 * Sortie de la page sur téléphone, comme la tête du tournoi. Ouverte depuis l'espace club : retour
 * à l'espace club. Sinon : page précédente si on vient d'ailleurs dans l'app, ou l'accueil (espace
 * joueur connecté, vitrine sinon).
 */
function ExitLink({ clubId }: { clubId?: string }) {
  const tr = useT()
  const account = useAccount()
  const back = router.canGoBack()
  const label = clubId
    ? tr('club.public.backToClub')
    : back
      ? tr('club.public.back')
      : tr('ja.padelJa')
  const exit = () => {
    if (clubId)
      return back
        ? router.back()
        : router.replace({ pathname: '/espace-club/[id]', params: { id: clubId } })
    if (back) return router.back()
    if (account) return router.replace('/mes-tournois')
    if (Platform.OS === 'web') window.location.assign(SITE_URL)
    else Linking.openURL(SITE_URL)
  }
  return (
    <View style={[styles.wrap, styles.exit]}>
      <Pressable
        accessibilityRole="link"
        onPress={exit}
        style={(s) => [
          styles.exitRow,
          // biome-ignore lint/suspicious/noExplicitAny: état focused propre à react-native-web
          (s as any).focused && focusRing(colors.blanc),
        ]}
      >
        <Icon icon={ArrowLeft} size={15} color={colors.blanc} />
        <Text style={styles.exitText}>{label}</Text>
      </Pressable>
    </View>
  )
}

/** Tournois groupés par mois de début, dans l'ordre du calendrier. */
function groupByMonth(list: Tournament[], label: (iso: string) => string) {
  const groups = new Map<string, Tournament[]>()
  for (const t of list) {
    const key = label(t.startsOn)
    groups.set(key, [...(groups.get(key) ?? []), t])
  }
  return [...groups.entries()]
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const p = useTheme()
  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: p.encre, borderColor: p.encre }]}>{title}</Text>
      {children}
    </View>
  )
}

/** Jour(s) du tournoi en Anton : « 14 », ou « 14–15 » sur deux jours. */
function useDays(t: Tournament) {
  const tr = useT()
  const day = (iso: string) => tr.date(iso, { day: 'numeric', timeZone: 'UTC' })
  const start = day(t.startsOn)
  const sameDay = t.endsOn.slice(0, 10) === t.startsOn.slice(0, 10)
  const sameMonth = t.endsOn.slice(0, 7) === t.startsOn.slice(0, 7)
  return {
    days: sameDay || !sameMonth ? start : `${start}–${day(t.endsOn)}`,
    weekday: tr.date(t.startsOn, { weekday: 'long', timeZone: 'UTC' }),
  }
}

/** Une ligne du tableau d'affichage : date en grand, nom et épreuves, état, actions. */
function FixtureRow({ t, wide, accent }: { t: Tournament; wide: boolean; accent: string }) {
  const tr = useT()
  const p = useTheme()
  const { days, weekday } = useDays(t)
  const hot = t.registrationOpen || live(t)
  const cancelled = t.status === 'CANCELLED'
  const openTournament = () => router.push({ pathname: '/t/[code]', params: { code: t.code } })
  const status = live(t)
    ? tr('club.public.live')
    : t.registrationOpen
      ? tr('club.public.registrationOpen')
      : cancelled
        ? tr('club.public.cancelled')
        : t.status === 'DRAFT'
          ? null
          : tr('club.public.registrationClosed')
  const postponed =
    t.postponedFrom && !cancelled
      ? tr('club.public.postponed', { from: publicDay(tr, t.postponedFrom).toUpperCase() })
      : null

  return (
    <View style={[styles.row, !wide && styles.rowNarrow, { borderColor: p.encre }]}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${t.name}, ${weekday} ${days}`}
        onPress={openTournament}
        style={(s) => [
          styles.rowMain,
          (s as Hover).hovered && { backgroundColor: p.blanc },
          // biome-ignore lint/suspicious/noExplicitAny: état focused propre à react-native-web
          (s as any).focused && focusRing(p.piste),
        ]}
      >
        <View style={[styles.date, wide && styles.dateWide, hot && { backgroundColor: accent }]}>
          <Text
            style={[
              styles.dateDay,
              !wide && styles.dateDayNarrow,
              { color: hot ? colors.blanc : p.encre },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {days}
          </Text>
          <Text style={[styles.dateWeekday, { color: hot ? colors.blanc : p.grisTexte }]}>
            {weekday}
          </Text>
        </View>
        <View style={styles.rowText}>
          {status ? (
            <View style={styles.statusLine}>
              {live(t) ? <View style={[styles.dot, { backgroundColor: p.piste }]} /> : null}
              <Text
                style={[
                  styles.status,
                  { color: cancelled ? p.alerte : hot ? p.piste : p.grisTexte },
                ]}
              >
                {status}
              </Text>
            </View>
          ) : null}
          {postponed ? <Text style={[styles.status, { color: p.alerte }]}>{postponed}</Text> : null}
          <Text style={[styles.name, { color: p.encre }]}>{t.name}</Text>
          {t.events.length ? (
            <View style={styles.events}>
              {t.events.map((e) => (
                <Text key={e} style={[styles.event, { color: p.encre, borderColor: p.encre }]}>
                  {e}
                </Text>
              ))}
            </View>
          ) : null}
        </View>
      </Pressable>
      {live(t) ? (
        <View style={[styles.cta, !wide && styles.ctaNarrow]}>
          <Button label={tr('club.public.follow')} variant="contour" onPress={openTournament} />
        </View>
      ) : null}
      {t.registrationOpen ? (
        <View style={[styles.cta, !wide && styles.ctaNarrow]}>
          <Button
            label={tr('club.public.register')}
            variant="bleu"
            onPress={() =>
              router.push({ pathname: '/inscription/[code]', params: { code: t.code } })
            }
          />
        </View>
      ) : null}
    </View>
  )
}

/** Tournoi joué : une ligne sobre qui mène aux résultats. */
function PastRow({ t, wide }: { t: Tournament; wide: boolean }) {
  const tr = useT()
  const p = useTheme()
  const date = tr.date(t.startsOn, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${t.name}, ${date} : ${tr('club.public.seeResults')}`}
      onPress={() => router.push({ pathname: '/t/[code]', params: { code: t.code } })}
      style={(s) => [
        styles.past,
        !wide && styles.pastNarrow,
        { borderColor: p.grisFond },
        (s as Hover).hovered && { backgroundColor: p.blanc },
        // biome-ignore lint/suspicious/noExplicitAny: état focused propre à react-native-web
        (s as any).focused && focusRing(p.piste),
      ]}
    >
      <Text style={[styles.pastDate, { color: p.grisTexte }]}>{date}</Text>
      <Text style={[styles.pastName, !wide && styles.pastNameNarrow, { color: p.encre }]}>
        {t.name}
      </Text>
      {wide ? (
        <Text style={[styles.pastLink, { color: p.piste }]}>{tr('club.public.seeResults')}</Text>
      ) : null}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  scroll: { flexGrow: 1, paddingBottom: 48 },
  wrap: { width: '100%', maxWidth: 960, alignSelf: 'center', paddingHorizontal: 20 },

  hero: { paddingTop: 40, paddingBottom: 32 },
  exit: { marginTop: -24, marginBottom: 24 },
  exitRow: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  exitText: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.blanc },
  heroRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 24 },
  heroRowNarrow: { flexDirection: 'column', alignItems: 'flex-start', gap: 16 },
  heroText: { flex: 1, minWidth: 0, gap: 8 },
  clubName: {
    fontFamily: fonts.display,
    fontSize: 72,
    lineHeight: 76,
    textTransform: 'uppercase',
    color: colors.blanc,
  },
  clubNameNarrow: { fontSize: 44, lineHeight: 48 },
  heroMeta: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.blanc },
  heroLead: { fontFamily: fonts.mono, fontSize: 15, lineHeight: 22, color: colors.blanc },

  body: { paddingTop: 32, gap: 40 },
  section: { gap: 16 },
  sectionTitle: {
    fontFamily: fonts.display,
    fontSize: 32,
    lineHeight: 38,
    textTransform: 'uppercase',
    borderBottomWidth: rules.section,
    paddingBottom: 6,
  },
  month: { gap: 0 },
  monthName: {
    fontFamily: fonts.monoBold,
    fontSize: 14,
    paddingBottom: 8,
    textTransform: 'capitalize',
  },
  empty: { fontFamily: fonts.mono, fontSize: 15, lineHeight: 22, maxWidth: 560 },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: rules.ligne,
    paddingVertical: 12,
    gap: 16,
  },
  rowNarrow: { flexDirection: 'column', alignItems: 'stretch', gap: 12 },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 16 },
  date: { width: 76, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
  dateWide: { width: 104 },
  dateDay: { fontFamily: fonts.display, fontSize: 48, lineHeight: 52 },
  dateDayNarrow: { fontSize: 36, lineHeight: 40 },
  dateWeekday: { fontFamily: fonts.monoMedium, fontSize: 12 },
  rowText: { flex: 1, minWidth: 0, gap: 6 },
  statusLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  status: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.5 },
  name: { fontFamily: fonts.display, fontSize: 26, lineHeight: 30 },
  events: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  event: {
    fontFamily: fonts.monoMedium,
    fontSize: 12,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  cta: { flexShrink: 0 },
  ctaNarrow: { alignSelf: 'stretch' },

  past: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 16,
    borderBottomWidth: 1,
    paddingVertical: 12,
  },
  pastNarrow: { flexDirection: 'column-reverse', alignItems: 'flex-start', gap: 2 },
  pastDate: { fontFamily: fonts.mono, fontSize: 13, width: 112 },
  pastNameNarrow: { flex: 0 },
  pastName: { flex: 1, fontFamily: fonts.monoMedium, fontSize: 15 },
  pastLink: { fontFamily: fonts.monoBold, fontSize: 13 },
  more: { alignItems: 'flex-start', paddingTop: 4 },
})
