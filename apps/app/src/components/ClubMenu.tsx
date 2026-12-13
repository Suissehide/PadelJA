import {
  ArrowLeftRight,
  Building2,
  ChartColumn,
  ClubLogo,
  CreditCard,
  colors,
  fonts,
  Globe,
  House,
  Icon,
  type LucideIcon,
  PaletteIcon,
  Plus,
  Trash2,
  Trophy,
} from '@padelja/design-system'
import type { MyClub, Tournament } from '@padelja/shared'
import { type Href, Link, router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { HoverLink, MENU_WIDTH, RAIL_HOVER } from '@/components/Rail'
import { api } from '@/lib/api'

/** Pages ouvertes depuis la page Club (plan, statistiques, outils) : « Club » reste surligné. */
const CLUB_PAGES = new Set([
  'plan',
  'statistiques',
  'ligues',
  'circuits',
  'animations',
  'reseau',
  'ecrans',
])

/**
 * Menu noir de l'espace club (maquette PJ-Menu-Club) : logo, club, navigation, bouton
 * « Nouveau tournoi » et utilisateur connecté en pied. Écrans hors tournoi.
 */
export function ClubMenu({ route, vue }: { route: string; vue?: string }) {
  // Utilisateur vu par l'API (session ou en-tête de dev) plutôt que la session du navigateur seule
  const [me, setMe] = useState<{ name: string | null; email: string } | null>(null)
  const [club, setClub] = useState<MyClub | null>(null)
  // Tournoi du jour : carte « En cours » qui mène au jour J (Terrains)
  const [live, setLive] = useState<Tournament | null>(null)
  useEffect(() => {
    api.GET('/clubs').then(({ data }) => setClub(data?.[0] ?? null))
    api.GET('/me').then(({ data }) => setMe(data ?? null))
    api
      .GET('/tournaments')
      .then(({ data }) => setLive(data?.find((t) => t.status === 'IN_PROGRESS') ?? null))
  }, [])
  type Item = { label: string; icon: LucideIcon; href: Href; selected: boolean }
  /** Menu en trois rubriques (maquette Web · Menu juge-arbitre, M3). */
  const groups: { title: string; items: Item[] }[] = [
    {
      title: 'Tournois',
      items: [
        { label: 'Accueil', icon: House, href: '/', selected: route === '' },
        { label: 'Tournois', icon: Trophy, href: '/tournois', selected: route === 'tournois' },
        {
          label: 'Corbeille',
          icon: Trash2,
          href: '/corbeille',
          selected: route === 'corbeille' || route === 'supprime',
        },
      ],
    },
    {
      title: 'Club',
      items: [
        {
          label: 'Club',
          icon: Building2,
          href: '/club',
          selected: (route === 'club' && !vue) || CLUB_PAGES.has(route),
        },
        ...(club
          ? [
              {
                label: 'Page publique',
                icon: Globe,
                href: { pathname: '/espace-club/[id]', params: { id: club.id } } as Href,
                selected: route === 'espace-club',
              },
            ]
          : []),
        {
          label: 'Identité',
          icon: PaletteIcon,
          href: '/club?vue=identite',
          selected: route === 'club' && vue === 'identite',
        },
        ...(club
          ? [
              {
                label: 'Statistiques',
                icon: ChartColumn,
                href: { pathname: '/statistiques/[id]', params: { id: club.id } } as Href,
                selected: route === 'statistiques',
              },
            ]
          : []),
      ],
    },
    {
      title: 'Compte',
      items: [
        {
          label: 'Abonnement',
          icon: CreditCard,
          href: '/abonnement',
          selected: route === 'abonnement',
        },
        ...(me
          ? [
              {
                label: 'Espace joueur',
                icon: ArrowLeftRight,
                href: '/mes-tournois' as Href,
                selected: false,
              },
            ]
          : []),
      ],
    },
  ]

  const name = me?.name || me?.email || ''
  const initials = name
    .split(/[\s@.]+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')
  return (
    <View style={styles.menu}>
      <View style={club ? styles.headClub : undefined}>
        <Link href="/" style={styles.logo}>
          PADEL JA
        </Link>
        {club ? (
          <Link href="/club" asChild>
            <Pressable style={styles.club} accessibilityRole="link">
              <ClubLogo name={club.name} image={club.logoUrl} size={44} round inverse />
              <View style={styles.grow}>
                <Text style={styles.clubName} numberOfLines={2}>
                  {club.name}
                </Text>
                {club.city ? <Text style={styles.clubInfo}>{club.city}</Text> : null}
              </View>
            </Pressable>
          </Link>
        ) : null}
      </View>
      <ScrollView style={styles.nav} contentContainerStyle={styles.navContent}>
        {live ? (
          <HoverLink
            href={{ pathname: '/terrains/[id]', params: { id: live.id } }}
            role="link"
            selected={false}
            style={(hovered) => [styles.live, hovered && styles.liveHover]}
          >
            <Text style={styles.liveKicker}>● EN COURS</Text>
            <Text style={styles.liveName} numberOfLines={2}>
              {live.name}
            </Text>
            <Text style={styles.liveLink}>Jour J →</Text>
          </HoverLink>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/tournoi-nouveau')}
          style={styles.cta}
        >
          <Icon icon={Plus} size={18} />
          <Text style={styles.ctaLabel}>Nouveau tournoi</Text>
        </Pressable>
        {groups.map((g) => (
          <View key={g.title}>
            <Text style={styles.section}>{g.title.toUpperCase()}</Text>
            {g.items.map((item) => (
              <HoverLink
                key={item.label}
                href={item.href}
                role="link"
                selected={item.selected}
                style={(hovered) => [
                  styles.item,
                  item.selected ? styles.itemOn : hovered && styles.itemHover,
                ]}
              >
                <Icon icon={item.icon} size={18} color={item.selected ? '#00599C' : colors.blanc} />
                <Text style={[styles.itemLabel, item.selected && styles.itemLabelOn]}>
                  {item.label}
                </Text>
              </HoverLink>
            ))}
          </View>
        ))}
      </ScrollView>
      <HoverLink
        href={me ? '/compte' : '/connexion'}
        role="link"
        selected={route === 'compte'}
        style={(hovered) => [styles.user, (hovered || route === 'compte') && styles.userHover]}
      >
        {me ? (
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
        ) : null}
        <View style={styles.grow}>
          <Text style={styles.userName} numberOfLines={1}>
            {name || 'Se connecter'}
          </Text>
          <Text style={styles.userHint}>{me ? 'Mon compte' : 'Lien reçu par e-mail'}</Text>
        </View>
        <View style={styles.chevron} />
      </HoverLink>
    </View>
  )
}

const styles = StyleSheet.create({
  menu: { width: MENU_WIDTH, maxWidth: '100%', height: '100%', backgroundColor: colors.piste },
  // Même hauteur que l'en-tête des pages (166 px) : le club se centre dans la bande sous le logo
  headClub: {
    minHeight: 166,
    // Filet blanc, comme sous le logo : sépare le club de la navigation
    borderBottomWidth: 1.5,
    borderColor: colors.blanc,
  },
  logo: {
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 32,
    color: colors.blanc,
    padding: 20,
    borderBottomWidth: 1.5,
    borderColor: colors.blanc,
  },
  club: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 16,
    paddingHorizontal: 20,
  },
  grow: { flex: 1, minWidth: 0 },
  clubName: {
    fontFamily: fonts.display,
    fontSize: 18,
    lineHeight: 20,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  clubInfo: { fontFamily: fonts.monoMedium, fontSize: 12, color: colors.blanc, marginTop: 4 },
  nav: { flex: 1, minHeight: 0 },
  navContent: { paddingVertical: 12, paddingBottom: 20 },
  item: {
    height: 42,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
  },
  section: {
    fontFamily: fonts.monoBold,
    fontSize: 11,
    letterSpacing: 0.9,
    color: '#D6E6F5',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 6,
  },
  live: { marginHorizontal: 20, marginTop: 4, padding: 12, gap: 6, backgroundColor: colors.encre },
  liveHover: { backgroundColor: '#333333' },
  liveKicker: { fontFamily: fonts.monoBold, fontSize: 11, letterSpacing: 0.6, color: colors.blanc },
  liveName: {
    fontFamily: fonts.display,
    fontSize: 19,
    lineHeight: 21,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  liveLink: {
    fontFamily: fonts.monoMedium,
    fontSize: 12,
    color: colors.blanc,
    textDecorationLine: 'underline',
    alignSelf: 'flex-end',
  },
  itemOn: { backgroundColor: colors.blanc },
  itemHover: { backgroundColor: RAIL_HOVER },
  itemLabel: { fontFamily: fonts.monoMedium, fontSize: 15, color: colors.blanc },
  itemLabelOn: { color: '#00599C', fontFamily: fonts.monoBold },
  cta: {
    marginHorizontal: 20,
    marginTop: 12,
    height: 46,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.blanc,
  },
  ctaLabel: {
    fontFamily: fonts.display,
    fontSize: 18,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  user: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 72,
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderTopWidth: 1.5,
    borderColor: colors.blanc,
  },
  avatar: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.blanc,
  },
  avatarText: { fontFamily: fonts.display, fontSize: 16, color: colors.encre },
  userHover: { backgroundColor: RAIL_HOVER },
  userName: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.blanc },
  userHint: { fontFamily: fonts.monoMedium, fontSize: 12, color: '#D6E6F5', marginTop: 4 },
  // Chevron dessiné (deux côtés d'un carré tourné) : l'encart mène à une page
  chevron: {
    width: 9,
    height: 9,
    marginRight: 3,
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderColor: colors.blanc,
    transform: [{ rotate: '45deg' }],
  },
})
