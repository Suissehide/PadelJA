import { ArrowRight, ChevronDown, colors, fonts, Icon } from '@padelja/design-system'
import { LOCALES } from '@padelja/shared'
import { type Href, Link, router } from 'expo-router'
import { type ReactNode, useState } from 'react'
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { authClient } from '@/lib/auth'
import { setLocale, useT } from '@/lib/i18n'
import { SITE_URL } from '@/lib/site'
import { useClubCount } from '@/lib/space'

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

/**
 * Mise en page bureau des pages joueur (maquettes « Web · Joueur ») : barre noire avec la
 * recherche de tournoi, « Trouver un tournoi », « Mes tournois », la langue et le compte.
 */
export function PlayerLayout({ route, children }: { route: string; children: ReactNode }) {
  const t = useT()
  const { data: session } = authClient.useSession()
  const clubs = useClubCount()
  const [q, setQ] = useState('')
  const search = () => {
    const v = q.trim()
    if (!v) return
    // Un code de tournoi (6 caractères) ouvre la page du tournoi, sinon la recherche du site
    if (/^[A-Za-z0-9]{6}$/.test(v))
      router.push({ pathname: '/t/[code]', params: { code: v.toUpperCase() } })
    else Linking.openURL(`${SITE_URL}/tournois?q=${encodeURIComponent(v)}`)
  }
  const next = LOCALES[(LOCALES.indexOf(t.locale) + 1) % LOCALES.length] ?? 'fr'
  return (
    <View style={styles.page}>
      <View style={styles.bar}>
        <Link href={`${SITE_URL}` as Href} style={styles.logo}>
          PADEL JA
        </Link>
        <TextInput
          value={q}
          onChangeText={setQ}
          onSubmitEditing={search}
          placeholder="Code ou nom du tournoi"
          placeholderTextColor={colors.grisClair}
          accessibilityLabel="Rechercher un tournoi"
          autoCorrect={false}
          style={styles.search}
        />
        <View style={styles.grow} />
        <Link href={`${SITE_URL}/tournois` as Href} style={styles.link}>
          Trouver un tournoi
        </Link>
        <Link href="/mes-tournois" style={[styles.link, route === 'mes-tournois' && styles.on]}>
          Mes tournois
        </Link>
        {clubs !== null ? (
          <Link href="/profil-joueur" style={[styles.link, route === 'profil-joueur' && styles.on]}>
            Mon profil
          </Link>
        ) : null}
        {/* Sélecteur d'espace : un JA (ou futur JA) passe à l'espace club */}
        {clubs !== null ? (
          <Link href={clubs ? '/' : '/club'} style={styles.link}>
            {clubs ? 'Espace club' : 'Organiser un tournoi'}
          </Link>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.language')}
          onPress={() => setLocale(next)}
          style={styles.box}
        >
          <Text style={styles.boxText}>{t.locale.toUpperCase()}</Text>
          <Icon icon={ChevronDown} size={13} color={colors.blanc} />
        </Pressable>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={session ? `Mon compte, ${session.user.name}` : 'Connexion'}
          onPress={() => router.push(session ? '/compte' : '/connexion')}
          style={[styles.box, styles.avatar]}
        >
          <Text style={styles.avatarText}>
            {session ? initials(session.user.name || session.user.email) : null}
          </Text>
          {session ? null : <Icon icon={ArrowRight} size={16} color={colors.blanc} />}
        </Pressable>
      </View>
      <View style={styles.grow}>{children}</View>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  bar: {
    height: 68,
    backgroundColor: colors.encre,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 28,
    paddingHorizontal: 32,
  },
  logo: { fontFamily: fonts.display, fontSize: 28, color: colors.blanc },
  search: {
    width: 420,
    height: 40,
    borderWidth: 1.5,
    borderColor: colors.blanc,
    color: colors.blanc,
    paddingHorizontal: 12,
    fontFamily: fonts.monoMedium,
    fontSize: 14,
  },
  grow: { flex: 1 },
  link: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.blanc, paddingVertical: 4 },
  on: { borderBottomWidth: 3, borderColor: colors.blanc },
  box: {
    height: 36,
    minWidth: 36,
    borderWidth: 1.5,
    borderColor: colors.blanc,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxText: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.blanc },
  avatar: { backgroundColor: colors.blanc },
  avatarText: { fontFamily: fonts.display, fontSize: 18, color: colors.encre },
})
