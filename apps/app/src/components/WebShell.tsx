import { colors, fonts } from '@padelja/design-system'
import { type Dashboard, dashboard } from '@padelja/scheduler'
import type { TournamentDetail } from '@padelja/shared'
import { type Href, Link, useGlobalSearchParams, usePathname } from 'expo-router'
import { type ReactNode, useCallback, useEffect, useState } from 'react'
import {
  Platform,
  Pressable,
  ScrollView,
  type StyleProp,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native'
import { api } from '@/lib/api'
import { useLive } from '@/lib/live'

/** Écrans dont l'id est celui du tournoi, et écrans d'une épreuve (id = épreuve, tournamentId en paramètre). */
const TOURNAMENT_ROUTES = new Set([
  'tournoi',
  'jour-j',
  'planning',
  'caisse',
  'convocations',
  'classement',
  'rapport',
  'bilan',
  'terrains',
  'durees',
  'pointage',
  'arbitres',
  'photos',
  'balles',
])
const EVENT_ROUTES = new Set([
  'epreuve',
  'poules',
  'tableau',
  'tirage',
  'placement',
  'formule',
  'impression',
])
/** Largeur à partir de laquelle l'espace JA passe en mise en page bureau (maquettes Web). */
export const DESKTOP_MIN = 1024

const GENDER = { MEN: 'M', WOMEN: 'D', MIXED: 'X' } as const
export const eventShortLabel = (e: { category: string; gender: keyof typeof GENDER }) =>
  `${e.category} ${GENDER[e.gender]}`

type Item = {
  label: string
  route: string
  href: (t: string, e: string | undefined) => Href | null
  match?: string
}

const ITEMS: Item[] = [
  {
    label: 'Tableau de bord',
    route: 'jour-j',
    href: (t) => ({ pathname: '/jour-j/[id]', params: { id: t } }),
  },
  {
    label: 'Planning',
    route: 'planning',
    href: (t) => ({ pathname: '/planning/[id]', params: { id: t } }),
  },
  {
    label: 'Poules',
    route: 'poules',
    href: (t, e) => (e ? { pathname: '/poules/[id]', params: { id: e, tournamentId: t } } : null),
  },
  {
    label: 'Tableaux',
    route: 'tableau',
    href: (t, e) => (e ? { pathname: '/tableau/[id]', params: { id: e, tournamentId: t } } : null),
  },
  {
    label: 'Tirage',
    route: 'tirage',
    href: (t, e) => (e ? { pathname: '/tirage/[id]', params: { id: e, tournamentId: t } } : null),
  },
  {
    label: 'Paires',
    route: 'epreuve',
    href: (t, e) => (e ? { pathname: '/epreuve/[id]', params: { id: e, tournamentId: t } } : null),
  },
  {
    label: 'Paiements',
    route: 'caisse',
    href: (t) => ({ pathname: '/caisse/[id]', params: { id: t } }),
  },
  {
    label: 'Convocations',
    route: 'convocations',
    href: (t) => ({ pathname: '/convocations/[id]', params: { id: t } }),
  },
  {
    label: 'Import MOJA',
    route: 'import',
    href: (t) => ({ pathname: '/import', params: { tournamentId: t } }),
  },
  {
    label: 'Export MOJA',
    route: 'classement',
    href: (t) => ({ pathname: '/classement/[id]', params: { id: t } }),
  },
  {
    label: 'Rapport',
    route: 'rapport',
    href: (t) => ({ pathname: '/rapport/[id]', params: { id: t } }),
  },
  { label: 'Club', route: 'club', href: () => '/club' },
]

// Dernier tournoi ouvert : le rail reste affiché sur les écrans sans id de tournoi (import, club)
let lastTournament: string | undefined
let lastEvent: string | undefined

/** Tournoi et épreuve de l'écran affiché, d'après la route. */
function useContext(): { route: string; tournamentId?: string; eventId?: string } {
  const route = usePathname().split('/')[1] ?? ''
  const params = useGlobalSearchParams<{ id?: string; tournamentId?: string }>()
  if (TOURNAMENT_ROUTES.has(route) && params.id) lastTournament = params.id
  else if (EVENT_ROUTES.has(route) && params.tournamentId) {
    lastTournament = params.tournamentId
    lastEvent = params.id
  } else if (route === 'import' && params.tournamentId) lastTournament = params.tournamentId
  else if (route !== 'club') return { route }
  return { route, tournamentId: lastTournament, eventId: lastEvent }
}

/**
 * Mise en page bureau de l'espace JA (maquettes « Web ») : rail bleu à gauche avec le tournoi,
 * la navigation et l'avancement ; l'écran affiché occupe le reste. Sur téléphone, rien ne change.
 */
export function WebShell({ children }: { children: ReactNode }) {
  const { width } = useWindowDimensions()
  const ctx = useContext()
  if (Platform.OS !== 'web' || width < DESKTOP_MIN) return <>{children}</>
  if (!ctx.tournamentId && GENERAL.some((g) => g.route === ctx.route))
    return (
      <View style={styles.shell}>
        <HomeRail route={ctx.route} />
        <View style={styles.main}>{children}</View>
      </View>
    )
  if (!ctx.tournamentId) return <>{children}</>
  return (
    <View style={styles.shell}>
      <Rail route={ctx.route} tournamentId={ctx.tournamentId} eventId={ctx.eventId} />
      <View style={styles.main}>{children}</View>
    </View>
  )
}

/** Écrans hors tournoi (accueil, création, import, club, compte) : rail avec la navigation générale. */
const GENERAL: { label: string; route: string; href: Href }[] = [
  { label: 'Mes tournois', route: '', href: '/' },
  { label: 'Nouveau tournoi', route: 'tournoi-nouveau', href: '/tournoi-nouveau' },
  { label: 'Import MOJA', route: 'import', href: '/import' },
  { label: 'Club', route: 'club', href: '/club' },
  { label: 'Mon compte', route: 'compte', href: '/compte' },
]

function HomeRail({ route }: { route: string }) {
  return (
    <View style={styles.rail}>
      <View style={styles.brand}>
        <Text style={styles.logo}>PADEL JA</Text>
        <Text style={styles.version}>V1</Text>
      </View>
      <View style={styles.tournament}>
        <Text style={styles.tournamentName}>Espace JA</Text>
        <Text style={styles.tournamentInfo}>Tournois, club et compte</Text>
      </View>
      <ScrollView style={styles.nav} contentContainerStyle={styles.navContent}>
        {GENERAL.map((item, i) => {
          const on = route === item.route
          return (
            <HoverLink
              key={item.label}
              href={item.href}
              role="link"
              selected={on}
              style={(hovered) => [styles.item, on ? styles.itemOn : hovered && styles.itemHover]}
            >
              <Text style={[styles.itemNo, on && styles.itemTextOn]}>
                {String(i + 1).padStart(2, '0')}
              </Text>
              <Text style={[styles.itemLabel, on && styles.itemTextOn]}>{item.label}</Text>
            </HoverLink>
          )
        })}
      </ScrollView>
    </View>
  )
}

const hhmm = (iso: string) =>
  new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
const day = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
  })

function Rail({
  route,
  tournamentId,
  eventId,
}: {
  route: string
  tournamentId: string
  eventId?: string
}) {
  const [t, setT] = useState<TournamentDetail | null>(null)
  const [d, setD] = useState<Dashboard | null>(null)
  const load = useCallback(async () => {
    const [detail, schedule] = await Promise.all([
      api.GET('/tournaments/{tournamentId}', { params: { path: { tournamentId } } }),
      api.GET('/tournaments/{tournamentId}/schedule', { params: { path: { tournamentId } } }),
    ])
    if (detail.data) {
      details.set(tournamentId, detail.data)
      setT(detail.data)
    }
    if (schedule.data) {
      const [h, m] = schedule.data.dayEndsAt.split(':').map(Number)
      const end = new Date()
      end.setHours(h ?? 23, m ?? 0, 0, 0)
      setD(dashboard(schedule.data.matches, schedule.data.courts.length, new Date(), end))
    }
  }, [tournamentId])
  useEffect(() => {
    load()
  }, [load])
  useLive(tournamentId, 'ja', load)

  const event = eventId ?? t?.events[0]?.id
  return (
    <View style={styles.rail}>
      <View style={styles.brand}>
        <Text style={styles.logo}>PADEL JA</Text>
        <Text style={styles.version}>V1</Text>
      </View>
      <Link href={{ pathname: '/tournoi/[id]', params: { id: tournamentId } }} asChild>
        <Pressable style={styles.tournament} accessibilityRole="link">
          <Text style={styles.tournamentName}>{t?.name ?? ' '}</Text>
          {t ? (
            <Text style={styles.tournamentInfo}>
              {[day(t.startsOn), ...t.events.map(eventShortLabel)].join(' · ')}
            </Text>
          ) : null}
        </Pressable>
      </Link>
      <ScrollView style={styles.nav} contentContainerStyle={styles.navContent}>
        {ITEMS.map((item, i) => {
          const href = item.href(tournamentId, event)
          if (!href) return null
          const on = route === item.route
          return (
            <HoverLink
              key={item.label}
              href={href}
              role="link"
              selected={on}
              style={(hovered) => [styles.item, on ? styles.itemOn : hovered && styles.itemHover]}
            >
              <Text style={[styles.itemNo, on && styles.itemTextOn]}>
                {String(i + 1).padStart(2, '0')}
              </Text>
              <Text style={[styles.itemLabel, on && styles.itemTextOn]}>{item.label}</Text>
            </HoverLink>
          )
        })}
      </ScrollView>
      {d && d.total > 0 ? (
        <View style={styles.progress}>
          <Text style={styles.progressValue}>
            {d.done}/{d.total}
          </Text>
          <Text style={styles.progressInfo}>
            Matchs joués{d.estimatedEnd ? ` · fin estimée ${hhmm(d.estimatedEnd)}` : ''}
          </Text>
        </View>
      ) : null}
    </View>
  )
}

/** En-tête de page bureau : surtitre, grand titre, actions à droite, filet épais. */
export function PageHeader({
  kicker,
  title,
  children,
}: {
  kicker?: string
  title: string
  children?: ReactNode
}) {
  return (
    <View style={styles.header}>
      <View style={styles.headerText}>
        {kicker ? <Text style={styles.kicker}>{kicker}</Text> : null}
        <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit>
          {title}
        </Text>
      </View>
      {children ? <View style={styles.headerActions}>{children}</View> : null}
    </View>
  )
}

/** Choix de l'épreuve dans l'en-tête (P100 M · P25 D) : garde l'écran, change d'épreuve. */
export function EventSwitch({
  events,
  current,
  href,
}: {
  events: { id: string; category: string; gender: keyof typeof GENDER }[]
  current: string
  href: (eventId: string) => Href
}) {
  if (events.length < 2) return null
  return (
    <View style={styles.switch}>
      {events.map((e) => {
        const on = e.id === current
        return (
          <HoverLink
            key={e.id}
            href={href(e.id)}
            role="tab"
            selected={on}
            style={(hovered) => [
              styles.switchItem,
              on ? styles.switchOn : hovered && styles.switchHover,
            ]}
          >
            <Text style={[styles.switchText, on && styles.switchTextOn]}>{eventShortLabel(e)}</Text>
          </HoverLink>
        )
      })}
    </View>
  )
}

/**
 * Lien de navigation en bloc avec état de survol : Link `asChild` ne sait pas appliquer un style
 * fonction de Pressable, on garde donc l'état ici et on passe un style simple.
 */
function HoverLink({
  href,
  role,
  selected,
  style,
  children,
}: {
  href: Href
  role: 'link' | 'tab'
  selected: boolean
  style: (hovered: boolean) => StyleProp<ViewStyle>
  children: ReactNode
}) {
  const [hovered, setHovered] = useState(false)
  return (
    <Link href={href} asChild>
      <Pressable
        accessibilityRole={role}
        accessibilityState={{ selected }}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        style={StyleSheet.flatten(style(hovered))}
      >
        {children}
      </Pressable>
    </Link>
  )
}

const details = new Map<string, TournamentDetail>()

/** Fiche du tournoi (nom, épreuves) partagée par le rail et les en-têtes, gardée en mémoire. */
export function useTournamentDetail(tournamentId: string | undefined) {
  const [t, setT] = useState(tournamentId ? details.get(tournamentId) : undefined)
  useEffect(() => {
    if (!tournamentId) return
    api
      .GET('/tournaments/{tournamentId}', { params: { path: { tournamentId } } })
      .then(({ data }) => {
        if (!data) return
        details.set(tournamentId, data)
        setT(data)
      })
  }, [tournamentId])
  return t
}

/** Mise en page bureau active pour l'écran ? (même règle que le rail) */
export function useDesktop() {
  const { width } = useWindowDimensions()
  return Platform.OS === 'web' && width >= DESKTOP_MIN
}

const RAIL_HOVER = '#005a99'

const styles = StyleSheet.create({
  shell: { flex: 1, flexDirection: 'row', backgroundColor: colors.papier },
  main: { flex: 1, minWidth: 0 },
  rail: { width: 240, backgroundColor: colors.piste },
  brand: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingTop: 24,
    paddingBottom: 20,
    paddingHorizontal: 22,
    borderBottomWidth: 1.5,
    borderBottomColor: colors.blanc,
  },
  logo: { fontFamily: fonts.display, fontSize: 30, color: colors.blanc, letterSpacing: 0.6 },
  version: { fontFamily: fonts.monoBold, fontSize: 11, color: colors.blanc },
  tournament: {
    padding: 20,
    paddingHorizontal: 22,
    gap: 8,
    borderBottomWidth: 1.5,
    borderBottomColor: colors.blanc,
  },
  tournamentName: {
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 32,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  tournamentInfo: {
    fontFamily: fonts.monoMedium,
    fontSize: 12,
    lineHeight: 17,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  nav: { flex: 1 },
  navContent: { paddingVertical: 12 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 40, paddingHorizontal: 22 },
  itemOn: { backgroundColor: colors.blanc },
  itemHover: { backgroundColor: RAIL_HOVER },
  itemNo: { fontFamily: fonts.monoMedium, fontSize: 11, color: colors.blanc },
  itemLabel: {
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  itemTextOn: { color: colors.pisteHover, fontFamily: fonts.monoBold },
  progress: {
    padding: 20,
    paddingHorizontal: 22,
    gap: 6,
    borderTopWidth: 1.5,
    borderTopColor: colors.blanc,
  },
  progressValue: { fontFamily: fonts.display, fontSize: 40, color: colors.blanc },
  progressInfo: { fontFamily: fonts.monoMedium, fontSize: 12, lineHeight: 17, color: colors.blanc },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 24,
    paddingTop: 28,
    paddingBottom: 16,
    paddingHorizontal: 32,
    borderBottomWidth: 4,
    borderBottomColor: colors.encre,
  },
  headerText: { flex: 1, minWidth: 0, gap: 10 },
  kicker: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    color: colors.grisTexte,
    textTransform: 'uppercase',
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 112,
    lineHeight: 104,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 4 },
  switch: { flexDirection: 'row', gap: 4 },
  switchItem: {
    height: 52,
    minWidth: 52,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.encre,
  },
  switchOn: { backgroundColor: colors.encre },
  switchHover: { backgroundColor: colors.grisFond },
  switchText: { fontFamily: fonts.display, fontSize: 26, color: colors.encre },
  switchTextOn: { color: colors.blanc },
})

/**
 * Écrans sans mise en page bureau dédiée : leur en-tête mobile prend la forme de `PageHeader`
 * (pleine largeur, titre en grand) et le contenu garde une colonne lisible.
 */
export const deskScreen = StyleSheet.create({
  content: { padding: 0, gap: 0, maxWidth: '100%', width: '100%' },
  header: { ...styles.header, flexDirection: 'column', alignItems: 'stretch', gap: 10 },
  kicker: styles.kicker,
  title: styles.title,
  body: { padding: 32, gap: 12, maxWidth: 880, width: '100%' },
  bodyMobile: { gap: 12 },
})
export function DeskBody({ desktop, children }: { desktop: boolean; children: ReactNode }) {
  return <View style={desktop ? deskScreen.body : deskScreen.bodyMobile}>{children}</View>
}
