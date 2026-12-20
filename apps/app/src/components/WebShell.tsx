import { ArrowLeft, colors, fonts, Icon } from '@padelja/design-system'
import { type Dashboard, dashboard } from '@padelja/scheduler'
import { STATUS_LABEL, type TournamentDetail } from '@padelja/shared'
import { type Href, useGlobalSearchParams, usePathname } from 'expo-router'
import { type ReactNode, useCallback, useEffect, useState } from 'react'
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { ClubMenu } from '@/components/ClubMenu'
import { DAY_ROUTES, DayLayout } from '@/components/DayBar'
import { DeskLayout } from '@/components/DeskLayout'
import { PlayerLayout } from '@/components/PlayerLayout'
import { HoverLink, Rail, railText } from '@/components/Rail'
import { api } from '@/lib/api'
import { useLive } from '@/lib/live'
import { PLAYER_SPACE, rememberSpace } from '@/lib/space'

/** Écrans dont l'id est celui du tournoi, et écrans d'une épreuve (id = épreuve, tournamentId en paramètre). */
const TOURNAMENT_ROUTES = new Set([
  'vue',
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
/** Pages joueur (maquettes « Web · Joueur ») : barre noire en haut, sans rail. */
const PLAYER_ROUTES = new Set([
  't',
  'c',
  // Page publique du club vue par un visiteur : même barre que le tournoi, pour en sortir
  'clubs',
  'inscription',
  'mes-tournois',
  'profil-joueur',
  'trouver',
  'podium',
])
/** Largeur à partir de laquelle l'espace JA passe en mise en page bureau (maquettes Web). */
export const DESKTOP_MIN = 1024

const GENDER = { MEN: 'M', WOMEN: 'D', MIXED: 'X' } as const
export const eventShortLabel = (e: { category: string; gender: keyof typeof GENDER }) =>
  `${e.category} ${GENDER[e.gender]}`

type Item = {
  label: string
  /** '' : en tête du menu, sans intitulé. */
  group: '' | 'Avant' | 'Jour J' | 'Après' | 'Réglages'
  route: string
  href: (t: string, e: string | undefined) => Href | null
  /** Vue de l'écran (paramètre `vue`) quand deux rubriques partagent une route. */
  vue?: string
  /** Autres routes ouvertes depuis cette rubrique : elle reste sélectionnée dessus. */
  also?: string[]
}

/** Rubriques du menu du tournoi rangées par moment (rail bureau et menu mobile). */
export function tournamentMenu(
  tournamentId: string,
  eventId: string | undefined,
  clubId: string | undefined,
  route: string,
  vue?: string,
  /** L'épreuve commence par des poules : « Résultats » ouvre les poules plutôt que le tableau. */
  poolsFirst = false,
) {
  return (['', 'Avant', 'Jour J', 'Après', 'Réglages'] as const).map((label) => ({
    label,
    items: ITEMS.filter((item) => item.group === label)
      .sort((a, b) => ORDER.indexOf(a.label) - ORDER.indexOf(b.label))
      .flatMap((item) => {
        const href =
          item.route === 'ecrans'
            ? clubId
              ? ({ pathname: '/ecrans/[id]', params: { id: clubId, tournamentId } } as Href)
              : null
            : item.label === 'Résultats' && poolsFirst && eventId
              ? ({ pathname: '/poules/[id]', params: { id: eventId, tournamentId } } as Href)
              : item.href(tournamentId, eventId)
        return href
          ? [
              {
                label: item.label,
                href,
                selected:
                  (route === item.route && item.vue === vue) || !!item.also?.includes(route),
              },
            ]
          : []
      }),
  }))
}

/** Ordre des rubriques dans le menu du tournoi (maquette PJ-Rail). */
const ORDER = [
  "Vue d'ensemble",
  'Inscriptions',
  'Paires',
  'Paiements',
  'Import MOJA',
  'Tirage',
  'Convocations',
  'Pointage',
  'Terrains',
  'Planning',
  'Résultats',
  'Export MOJA',
  'Rapport',
  'Bilan',
  'Paramètres',
  'Équipe du tournoi',
  'Personnalisation',
]

const ITEMS: Item[] = [
  {
    label: "Vue d'ensemble",
    group: '',
    route: 'vue',
    href: (t) => ({ pathname: '/vue/[id]', params: { id: t } }),
  },
  {
    label: 'Pointage',
    group: 'Jour J',
    route: 'pointage',
    href: (t) => ({ pathname: '/pointage/[id]', params: { id: t } }),
  },
  {
    label: 'Terrains',
    group: 'Jour J',
    route: 'terrains',
    href: (t) => ({ pathname: '/terrains/[id]', params: { id: t } }),
    // Ancien « Tableau de bord » : ses chiffres et son « À faire » sont en tête de Terrains
    also: ['jour-j'],
  },
  {
    label: 'Planning',
    group: 'Jour J',
    route: 'planning',
    href: (t) => ({ pathname: '/planning/[id]', params: { id: t } }),
  },
  {
    // Poules et tableau final d'une épreuve, réunis : bascule en tête de page (ResultsTabs)
    label: 'Résultats',
    group: 'Jour J',
    route: 'tableau',
    href: (t, e) => (e ? { pathname: '/tableau/[id]', params: { id: e, tournamentId: t } } : null),
    also: ['poules'],
  },
  {
    label: 'Tirage',
    group: 'Avant',
    route: 'tirage',
    href: (t, e) => (e ? { pathname: '/tirage/[id]', params: { id: e, tournamentId: t } } : null),
  },
  {
    label: 'Paires',
    group: 'Avant',
    route: 'epreuve',
    href: (t, e) => (e ? { pathname: '/epreuve/[id]', params: { id: e, tournamentId: t } } : null),
  },
  {
    label: 'Paiements',
    group: 'Avant',
    route: 'caisse',
    href: (t) => ({ pathname: '/caisse/[id]', params: { id: t } }),
  },
  {
    label: 'Convocations',
    group: 'Avant',
    route: 'convocations',
    href: (t) => ({ pathname: '/convocations/[id]', params: { id: t } }),
  },
  {
    label: 'Import MOJA',
    group: 'Avant',
    route: 'import',
    href: (t) => ({ pathname: '/import', params: { tournamentId: t } }),
  },
  {
    label: 'Export MOJA',
    group: 'Après',
    route: 'classement',
    href: (t) => ({ pathname: '/classement/[id]', params: { id: t } }),
  },
  {
    label: 'Rapport',
    group: 'Après',
    route: 'rapport',
    href: (t) => ({ pathname: '/rapport/[id]', params: { id: t } }),
  },
  {
    label: 'Inscriptions',
    group: 'Avant',
    route: 'epreuve',
    vue: 'inscriptions',
    href: (t, e) =>
      e
        ? { pathname: '/epreuve/[id]', params: { id: e, tournamentId: t, vue: 'inscriptions' } }
        : null,
  },
  {
    label: 'Bilan',
    group: 'Après',
    route: 'bilan',
    href: (t) => ({ pathname: '/bilan/[id]', params: { id: t } }),
  },
  {
    label: 'Paramètres',
    group: 'Réglages',
    route: 'tournoi',
    href: (t) => ({ pathname: '/tournoi/[id]', params: { id: t } }),
  },
  {
    label: 'Équipe du tournoi',
    group: 'Réglages',
    route: 'arbitres',
    href: (t) => ({ pathname: '/arbitres/[id]', params: { id: t } }),
  },
  {
    label: 'Personnalisation',
    group: 'Réglages',
    route: 'ecrans',
    href: () => null,
  },
]

// Dernier tournoi ouvert : le rail reste sur les écrans d'épreuve et sur import ou club ouverts depuis le rail
let lastTournament: string | undefined
let lastEvent: string | undefined

/** Tournoi et épreuve de l'écran affiché, d'après la route. */
function useContext(): {
  route: string
  tournamentId?: string
  eventId?: string
  vue?: string
  depuis?: string
} {
  const route = usePathname().split('/')[1] ?? ''
  const params = useGlobalSearchParams<{
    id?: string
    tournamentId?: string
    vue?: string
    depuis?: string
  }>()
  if (TOURNAMENT_ROUTES.has(route) && params.id) lastTournament = params.id
  else if (EVENT_ROUTES.has(route) && params.tournamentId) {
    lastTournament = params.tournamentId
    lastEvent = params.id
  } else if (['import', 'club', 'ecrans', 'aide'].includes(route) && params.tournamentId)
    lastTournament = params.tournamentId
  else return { route, vue: params.vue, depuis: params.depuis }
  return { route, tournamentId: lastTournament, eventId: lastEvent, vue: params.vue }
}

/**
 * Mise en page bureau de l'espace JA (maquettes « Web ») : rail bleu à gauche avec le tournoi,
 * la navigation et l'avancement ; l'écran affiché occupe le reste. Sur téléphone, tournoi en cours :
 * barre du bas du jour J (DayLayout) sur Pointage, Terrains, Planning et le menu du tournoi.
 */
export function WebShell({ children }: { children: ReactNode }) {
  const { width } = useWindowDimensions()
  const ctx = useContext()
  const phone = Platform.OS !== 'web' || width < DESKTOP_MIN
  // Dernier espace ouvert (joueur ou club) : la prochaine connexion y mène
  useEffect(() => {
    if (PLAYER_SPACE.has(ctx.route)) rememberSpace('joueur')
    else if (ctx.tournamentId || (GENERAL.has(ctx.route) && !NEUTRAL.has(ctx.route)))
      rememberSpace('club')
  }, [ctx.route, ctx.tournamentId])
  // Téléphone, tournoi en cours : barre du bas du jour J sur ses écrans
  const day = useTournamentDetail(phone && DAY_ROUTES.has(ctx.route) ? ctx.tournamentId : undefined)
  // Poules et tableau d'une épreuve : une seule rubrique « Résultats », bascule en tête de page
  const results =
    RESULT_ROUTES.has(ctx.route) && ctx.tournamentId && ctx.eventId ? (
      <View style={styles.resultsPage}>
        <ResultsTabs route={ctx.route} tournamentId={ctx.tournamentId} eventId={ctx.eventId} />
        <View style={styles.resultsBody}>{children}</View>
      </View>
    ) : null
  // Téléphone, écrans propres à l'espace joueur : barre joueur avec ses onglets
  if (phone && PLAYER_SPACE.has(ctx.route))
    return (
      <PlayerLayout route={ctx.route} phone>
        {children}
      </PlayerLayout>
    )
  if (phone)
    return day?.status === 'IN_PROGRESS' && ctx.tournamentId ? (
      <DayLayout tournamentId={ctx.tournamentId} route={ctx.route}>
        {results ?? children}
      </DayLayout>
    ) : (
      (results ?? <>{children}</>)
    )
  // Page publique du club ouverte depuis l'espace club : le JA garde son menu pour y revenir
  if (ctx.route === 'clubs' && ctx.depuis === 'club')
    return <DeskLayout rail={<ClubMenu route="espace-club" />}>{children}</DeskLayout>
  if (PLAYER_ROUTES.has(ctx.route)) return <PlayerLayout route={ctx.route}>{children}</PlayerLayout>
  if (ctx.tournamentId)
    return (
      <DeskLayout
        rail={
          <TournamentRail
            route={ctx.route}
            vue={ctx.vue}
            tournamentId={ctx.tournamentId}
            eventId={ctx.eventId}
          />
        }
      >
        {results ?? children}
      </DeskLayout>
    )
  if (GENERAL.has(ctx.route))
    return <DeskLayout rail={<ClubMenu route={ctx.route} vue={ctx.vue} />}>{children}</DeskLayout>
  return <>{children}</>
}

/** Écrans hors tournoi (accueil, création, import, club, compte) : menu noir du club. */
const GENERAL = new Set([
  'plan',
  '',
  'tournois',
  'tournoi-nouveau',
  'import',
  'club',
  'club-nouveau',
  'compte',
  'espace-club',
  'statistiques',
  // Outils du club, ouverts depuis la page Club (Écrans TV hors tournoi)
  'ligues',
  'circuits',
  'animations',
  'reseau',
  'ecrans',
  'corbeille',
  'abonnement',
  'introuvable',
  'supprime',
])

/** Écrans du menu du club ouverts aussi depuis l'espace joueur : ils ne changent pas d'espace. */
const NEUTRAL = new Set(['compte', 'introuvable', 'supprime'])

const hhmm = (iso: string) =>
  new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
const day = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
  })

/** Tournoi et avancement de la journée (matchs joués, fin estimée), tenus à jour en direct. */
export function useTournamentProgress(tournamentId: string | undefined) {
  const [t, setT] = useState<TournamentDetail | null>(null)
  const [d, setD] = useState<Dashboard | null>(null)
  const load = useCallback(async () => {
    if (!tournamentId) return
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
  return { t, d }
}

function TournamentRail({
  route,
  vue,
  tournamentId,
  eventId,
}: {
  route: string
  vue?: string
  tournamentId: string
  eventId?: string
}) {
  const { t, d } = useTournamentProgress(tournamentId)

  const event = eventId ?? t?.events[0]?.id
  const format = t?.events.find((e) => e.id === event)?.drawFormat ?? ''
  const groups = tournamentMenu(tournamentId, event, t?.clubId, route, vue, /POULE/i.test(format))
  return (
    <Rail
      title={t?.name ?? ' '}
      status={t ? STATUS_LABEL[t.status] : undefined}
      info={t ? [day(t.startsOn), ...t.events.map(eventShortLabel)].join(' · ') : undefined}
      titleHref={{ pathname: '/vue/[id]', params: { id: tournamentId } }}
      groups={groups}
      footer={
        d && d.total > 0 ? (
          <>
            <Text style={railText.value}>
              {d.done}/{d.total}
            </Text>
            <Text style={railText.info}>
              Matchs joués{d.estimatedEnd ? ` · fin estimée ${hhmm(d.estimatedEnd)}` : ''}
            </Text>
          </>
        ) : undefined
      }
    />
  )
}

/** En-tête de page bureau : surtitre, grand titre, actions à droite, filet épais. */
export function PageHeader({
  kicker,
  title,
  back,
  tone,
  children,
}: {
  kicker?: string
  title: string
  /** Bouton retour en tête (« ← Club ») : pages ouvertes depuis une autre page, hors menu. */
  back?: { label: string; onPress: () => void }
  /** « piste » : titre blanc sur aplat bleu (espace joueur, maquette JC-B). */
  tone?: 'piste'
  children?: ReactNode
}) {
  const blue = tone === 'piste'
  return (
    <View style={[styles.header, blue && styles.headerBlue]}>
      <View style={[styles.headerText, back && styles.headerTextBack]}>
        {back ? (
          <View style={styles.kickerRow}>
            <BackLink label={back.label} onPress={back.onPress} />
            {kicker ? <Text style={[styles.kicker, styles.shrink]}>{kicker}</Text> : null}
          </View>
        ) : kicker ? (
          <Text style={[styles.kicker, blue && styles.kickerBlue]}>{kicker}</Text>
        ) : null}
        <Text style={[styles.title, blue && styles.titleBlue]} numberOfLines={2}>
          {title}
        </Text>
      </View>
      {children ? <View style={styles.headerActions}>{children}</View> : null}
    </View>
  )
}

const RESULT_ROUTES = new Set(['poules', 'tableau'])

/** Bascule Poules / Tableau final d'une épreuve (rubrique « Résultats » du menu du tournoi). */
function ResultsTabs({
  route,
  tournamentId,
  eventId,
}: {
  route: string
  tournamentId: string
  eventId: string
}) {
  const tabs = [
    { route: 'poules', label: 'Poules', pathname: '/poules/[id]' },
    { route: 'tableau', label: 'Tableau final', pathname: '/tableau/[id]' },
  ] as const
  return (
    <View style={styles.resultsBar} accessibilityRole="tablist">
      <Text style={styles.resultsLabel}>RÉSULTATS</Text>
      {tabs.map((t) => {
        const on = t.route === route
        return (
          <HoverLink
            key={t.route}
            href={{ pathname: t.pathname, params: { id: eventId, tournamentId } }}
            role="tab"
            selected={on}
            style={(hovered) => [
              styles.resultsTab,
              on ? styles.resultsTabOn : hovered && styles.switchHover,
            ]}
          >
            <Text style={[styles.resultsTabText, on && styles.switchTextOn]}>{t.label}</Text>
          </HoverLink>
        )
      })}
    </View>
  )
}

/** Bouton retour encadré (« ← Club »), en tête de page, sur ordinateur comme sur téléphone. */
export function BackLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`Retour : ${label}`}
      onPress={onPress}
      style={({ hovered }) => [styles.back, hovered && styles.backHover]}
    >
      {({ hovered }) => (
        <>
          <Icon icon={ArrowLeft} size={15} color={hovered ? colors.blanc : colors.encre} />
          <Text style={[styles.backText, hovered && styles.backTextHover]}>{label}</Text>
        </>
      )}
    </Pressable>
  )
}

/** Choix de l'épreuve dans l'en-tête (P100 M · P25 D) : garde l'écran, change d'épreuve. */
/** Même bascule que EventSwitch, sans changer d'adresse (filtre local, ex. épreuve du planning). */
export function SwitchBar<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <View style={styles.switch}>
      {options.map((o) => {
        const on = o.value === value
        return (
          <Pressable
            key={o.value}
            role="tab"
            aria-selected={on}
            onPress={() => onChange(o.value)}
            style={({ hovered }: { hovered?: boolean }) => [
              styles.switchItem,
              on ? styles.switchOn : hovered && styles.switchHover,
            ]}
          >
            <Text style={[styles.switchText, on && styles.switchTextOn]}>{o.label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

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

const styles = StyleSheet.create({
  // Même hauteur que la tête des menus (166 px, filet compris) : le filet noir est aligné
  header: {
    minHeight: 166,
    paddingTop: 20,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 24,
    paddingBottom: 12,
    paddingHorizontal: 32,
    borderBottomWidth: 4,
    borderBottomColor: colors.encre,
  },
  headerBlue: { backgroundColor: colors.piste },
  kickerBlue: { color: '#D6E6F5' },
  titleBlue: { color: colors.blanc },
  // Espace pour les accents des capitales (É, È) au-dessus du titre
  headerText: { flex: 1, minWidth: 0, gap: 24 },
  headerTextBack: { gap: 14 },
  resultsPage: { flex: 1, minHeight: 0 },
  resultsBody: { flex: 1, minHeight: 0 },
  resultsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 32,
    paddingVertical: 8,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
  },
  resultsLabel: {
    fontFamily: fonts.monoBold,
    fontSize: 11,
    letterSpacing: 0.8,
    color: colors.grisTexte,
    marginRight: 8,
  },
  resultsTab: {
    height: 36,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.encre,
  },
  resultsTabOn: { backgroundColor: colors.encre },
  resultsTabText: {
    fontFamily: fonts.display,
    fontSize: 16,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  kickerRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  shrink: { flexShrink: 1 },
  back: {
    height: 30,
    paddingLeft: 8,
    paddingRight: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
    alignSelf: 'flex-start',
  },
  backHover: { backgroundColor: colors.encre },
  backText: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.encre },
  backTextHover: { color: colors.blanc },
  kicker: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    color: colors.grisTexte,
    textTransform: 'uppercase',
  },
  title: {
    // Un titre trop long passe à la ligne entre deux mots, jamais au milieu d'un mot
    ...(Platform.OS === 'web' ? ({ overflowWrap: 'normal', wordBreak: 'keep-all' } as object) : {}),
    fontFamily: fonts.display,
    fontSize: 112,
    lineHeight: 104,
    // Place pour les accents des capitales (É, È) que la coupe à deux lignes rognerait
    paddingTop: 18,
    marginTop: -18,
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
  header: {
    ...styles.header,
    flexDirection: 'column',
    alignItems: 'stretch',
    justifyContent: 'flex-end',
    gap: 24,
  },
  kicker: styles.kicker,
  title: styles.title,
  body: { padding: 32, gap: 12, maxWidth: 880, width: '100%' },
  bodyMobile: { gap: 12 },
})
export function DeskBody({ desktop, children }: { desktop: boolean; children: ReactNode }) {
  return <View style={desktop ? deskScreen.body : deskScreen.bodyMobile}>{children}</View>
}
