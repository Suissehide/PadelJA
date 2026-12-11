import { ClubLogo, colors, fonts } from '@padelja/design-system'
import type { MyClub } from '@padelja/shared'
import { type Href, Link, router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { HoverLink } from '@/components/Rail'
import { api } from '@/lib/api'
import { authClient } from '@/lib/auth'

/**
 * Menu noir de l'espace club (maquette PJ-Menu-Club) : logo, club, navigation, bouton
 * « Nouveau tournoi » et utilisateur connecté en pied. Écrans hors tournoi.
 */
export function ClubMenu({ route, list }: { route: string; list?: boolean }) {
  const { data: session } = authClient.useSession()
  const [club, setClub] = useState<MyClub | null>(null)
  useEffect(() => {
    api.GET('/clubs').then(({ data }) => setClub(data?.[0] ?? null))
  }, [])
  const items: { label: string; href: Href; selected: boolean }[] = [
    { label: 'Accueil', href: '/', selected: route === '' && !list },
    { label: 'Tournois', href: '/?vue=liste', selected: route === '' && !!list },
    { label: 'Import MOJA', href: '/import', selected: route === 'import' },
    { label: 'Club', href: '/club', selected: route === 'club' },
    ...(club
      ? [
          {
            label: 'Page publique',
            href: { pathname: '/clubs/[id]', params: { id: club.id } } as Href,
            selected: false,
          },
          {
            label: 'Statistiques',
            href: { pathname: '/espace-club/[id]', params: { id: club.id } } as Href,
            selected: route === 'espace-club',
          },
        ]
      : []),
  ]
  const name = session?.user.name || session?.user.email || ''
  const initials = name
    .split(/[\s@.]+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')
  return (
    <View style={styles.menu}>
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
      <View style={styles.nav}>
        {items.map((item) => (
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
            <Text style={[styles.itemLabel, item.selected && styles.itemLabelOn]}>
              {item.label}
            </Text>
          </HoverLink>
        ))}
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/tournoi-nouveau')}
          style={styles.cta}
        >
          <Text style={styles.ctaLabel}>+ Nouveau tournoi</Text>
        </Pressable>
      </View>
      <Link href={session ? '/compte' : '/connexion'} asChild>
        <Pressable style={styles.user} accessibilityRole="link">
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials || '→'}</Text>
          </View>
          <View style={styles.grow}>
            <Text style={styles.userName} numberOfLines={1}>
              {name || 'Se connecter'}
            </Text>
            {session ? <Text style={styles.clubInfo}>Juge-arbitre</Text> : null}
          </View>
        </Pressable>
      </Link>
    </View>
  )
}

const HOVER = '#262626'
const LINE = '#333333'

const styles = StyleSheet.create({
  menu: { width: 240, backgroundColor: colors.encre },
  logo: {
    fontFamily: fonts.display,
    fontSize: 30,
    color: colors.blanc,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderColor: LINE,
  },
  club: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 20,
    borderBottomWidth: 1,
    borderColor: LINE,
  },
  grow: { flex: 1, minWidth: 0 },
  clubName: {
    fontFamily: fonts.display,
    fontSize: 18,
    lineHeight: 20,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  clubInfo: { fontFamily: fonts.monoMedium, fontSize: 12, color: colors.grisClair, marginTop: 2 },
  nav: { flex: 1, paddingVertical: 12 },
  item: { height: 44, justifyContent: 'center', paddingHorizontal: 20 },
  itemOn: { backgroundColor: colors.papier },
  itemHover: { backgroundColor: HOVER },
  itemLabel: { fontFamily: fonts.monoBold, fontSize: 15, color: colors.blanc },
  itemLabelOn: { color: colors.encre },
  cta: {
    margin: 20,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.piste,
  },
  ctaLabel: {
    fontFamily: fonts.display,
    fontSize: 20,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  user: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 20,
    borderTopWidth: 1,
    borderColor: LINE,
  },
  avatar: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.blanc,
  },
  avatarText: { fontFamily: fonts.display, fontSize: 18, color: colors.encre },
  userName: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.blanc },
})
