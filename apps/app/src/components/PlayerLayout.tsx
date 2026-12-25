import {
  Building2,
  CalendarDays,
  ChevronDown,
  colors,
  fonts,
  Icon,
  type LucideIcon,
  Menu,
  Search,
  Trophy,
  User,
} from '@padelja/design-system'
import { LOCALE_NAMES, LOCALES, type MessageKey } from '@padelja/shared'
import { type Href, Link, router } from 'expo-router'
import { type ReactNode, useState } from 'react'
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { HoverLink } from '@/components/Rail'
import { authClient, endSession } from '@/lib/auth'
import { setLocale, tr, useT } from '@/lib/i18n'
import { useInstall } from '@/lib/install'
import { SITE_URL } from '@/lib/site'
import { useAccount } from '@/lib/space'

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

/** Onglets de l'espace joueur (maquette Web · Joueur, fiche JT) ; Mon profil est dans le menu du compte. */
const TABS: {
  route: string
  label: MessageKey
  short: MessageKey
  icon: LucideIcon
  href: Href
}[] = [
  {
    route: 'mes-tournois',
    label: 'nav.myTournaments',
    short: 'nav.myTournaments',
    icon: CalendarDays,
    href: '/mes-tournois',
  },
  {
    route: 'trouver',
    label: 'nav.find',
    short: 'nav.findShort',
    icon: Search,
    href: '/trouver',
  },
]

/** Un code de tournoi (6 caractères) ouvre le tournoi, sinon la recherche par ville. */
export function searchTournament(v: string) {
  const q = v.trim()
  if (!q) return
  if (/^[A-Za-z0-9]{6}$/.test(q))
    router.push({ pathname: '/t/[code]', params: { code: q.toUpperCase() } })
  else router.push({ pathname: '/trouver', params: { ville: q } })
}

/**
 * Barre du haut des pages joueur (maquette Web · Joueur, fiche JT) : logo et repère « JOUEUR »,
 * trois onglets, recherche, langue, passage à l'espace club, compte. Sans session : pas
 * d'onglets, bouton « Se connecter ». Sur téléphone (`phone`) : logo, recherche, compte, puis
 * les onglets en dessous.
 */
export function PlayerLayout({
  route,
  phone,
  children,
}: {
  route: string
  phone?: boolean
  children: ReactNode
}) {
  const t = useT()
  const { data: session } = authClient.useSession()
  // Compte vu par l'API (session ou en-tête de dev), comme le menu du club
  const account = useAccount()
  const install = useInstall().state
  const connected = !!session || !!account
  const clubs = account?.clubs ?? null
  const [q, setQ] = useState('')
  const [searching, setSearching] = useState(false)
  const [focused, setFocused] = useState(false)
  const name = session?.user.name || session?.user.email || account?.email || ''

  const logo = (
    <Link href={(connected ? '/mes-tournois' : SITE_URL) as Href} asChild>
      <Pressable accessibilityRole="link" style={styles.logoLink}>
        <Text style={[styles.logo, phone && styles.logoPhone]}>{tr('ja.padelJa')}</Text>
        <Text style={styles.tag}>{t('nav.player')}</Text>
      </Pressable>
    </Link>
  )
  const searchBox = (
    <View style={[styles.search, phone && styles.searchPhone, focused && styles.searchFocus]}>
      <Icon icon={Search} size={15} color="#D6E6F5" />
      <TextInput
        value={q}
        onChangeText={setQ}
        onSubmitEditing={() => searchTournament(q)}
        placeholder={t('nav.searchPlaceholder')}
        placeholderTextColor="#B8D3E8"
        accessibilityLabel={t('nav.search')}
        autoCorrect={false}
        autoFocus={phone}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        // Pas d'anneau du navigateur sur le champ : c'est le cadre qui s'éclaire (fond noir)
        style={[styles.searchInput, Platform.OS === 'web' && noOutline]}
      />
    </View>
  )
  const languages = LOCALES.map((l) => ({
    label: LOCALE_NAMES[l],
    selected: l === t.locale,
    onPress: () => setLocale(l),
  }))
  // Compte : menu de l'espace joueur (profil, espace club, déconnexion), pas la page du JA
  const accountButton = connected ? (
    <Menu
      triggerLabel={t('nav.account', { name })}
      triggerStyle={styles.account}
      width={240}
      items={[
        { label: t('nav.profile'), onPress: () => router.push('/profil-joueur') },
        // Ordinateur : la bascule Joueur / Club est dans la barre ; téléphone : ici
        ...(phone && clubs ? [{ label: t('nav.clubSpace'), onPress: () => router.push('/') }] : []),
        ...(install === 'installed'
          ? []
          : [{ label: t('nav.install'), onPress: () => router.push('/installer') }]),
        // Ordinateur : le choix de langue a son propre menu dans la barre
        ...(phone ? languages : []),
        {
          label: t('nav.signOut'),
          onPress: async () => {
            await endSession()
            // Pas /mes-tournois : réservée, son 401 laissait « Connexion requise » en toast sur /connexion
            router.replace('/connexion')
          },
        },
      ]}
      trigger={() => (
        <>
          <View style={styles.initials}>
            <Text style={styles.initialsText}>{initials(name)}</Text>
          </View>
          {phone ? null : <Icon icon={ChevronDown} size={13} />}
        </>
      )}
    />
  ) : (
    <Pressable
      accessibilityRole="link"
      onPress={() => router.push('/connexion')}
      style={styles.login}
    >
      <Text style={styles.loginText}>{t('nav.signIn')}</Text>
    </Pressable>
  )

  if (phone) {
    // Téléphone : la barre n'apparaît que sur les écrans propres à l'espace joueur
    return (
      <View style={styles.page}>
        <View style={styles.barPhone}>
          <View style={styles.rowPhone}>
            {logo}
            <View style={styles.grow} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('nav.search')}
              onPress={() => setSearching((v) => !v)}
              style={styles.iconBox}
            >
              <Icon icon={Search} size={18} color={colors.blanc} />
            </Pressable>
            {accountButton}
          </View>
          {searching ? <View style={styles.searchRow}>{searchBox}</View> : null}
          {connected ? (
            <View style={styles.tabsPhone} accessibilityRole="tablist">
              {TABS.map((tab) => {
                const on = tab.route === route
                return (
                  <Link key={tab.route} href={tab.href} asChild>
                    <Pressable
                      accessibilityRole="tab"
                      accessibilityState={{ selected: on }}
                      // Link asChild refuse un tableau de styles : page blanche en développement
                      style={StyleSheet.flatten([styles.tabPhone, on && styles.tabOn])}
                    >
                      <Icon icon={tab.icon} size={18} color={colors.blanc} />
                      <Text style={[styles.tabPhoneText, on && styles.tabTextOn]}>
                        {t(tab.short)}
                      </Text>
                    </Pressable>
                  </Link>
                )
              })}
            </View>
          ) : null}
        </View>
        <View style={styles.grow}>{children}</View>
      </View>
    )
  }

  return (
    <View style={styles.page}>
      <View style={styles.bar}>
        {logo}
        {connected ? (
          <View style={styles.tabs} accessibilityRole="tablist">
            {TABS.map((tab) => {
              const on = tab.route === route
              return (
                <HoverLink
                  key={tab.route}
                  href={tab.href}
                  role="tab"
                  selected={on}
                  style={(hovered) => [
                    styles.tab,
                    (on || hovered) && styles.tabHover,
                    on && styles.tabOn,
                  ]}
                >
                  <Icon icon={tab.icon} size={16} color={colors.blanc} />
                  <Text style={[styles.tabText, on && styles.tabTextOn]}>{t(tab.label)}</Text>
                </HoverLink>
              )
            })}
          </View>
        ) : null}
        <View style={styles.grow} />
        {searchBox}
        {/* Langue : vraie liste (Français, English, Español), la langue en cours cochée */}
        <Menu
          triggerLabel={t('common.language')}
          triggerStyle={styles.box}
          width={180}
          items={languages}
          trigger={() => (
            <>
              <Text style={styles.boxText}>{t.locale.toUpperCase()}</Text>
              <Icon icon={ChevronDown} size={13} color={colors.blanc} />
            </>
          )}
        />
        {/* Passage à l'autre espace : bascule si le compte a un club, sinon créer le club */}
        {connected && clubs ? (
          <View
            style={styles.space}
            accessibilityRole="tablist"
            accessibilityLabel={t('nav.space')}
          >
            <View
              style={[styles.spaceCell, styles.spaceOn]}
              accessibilityState={{ selected: true }}
            >
              <Icon icon={User} size={14} />
              <Text style={[styles.spaceText, styles.spaceTextOn]}>{t('nav.player')}</Text>
            </View>
            <Link href="/" asChild>
              <Pressable accessibilityRole="tab" style={styles.spaceCell}>
                <Icon icon={Building2} size={14} color={colors.blanc} />
                <Text style={styles.spaceText}>{t('nav.club')}</Text>
              </Pressable>
            </Link>
          </View>
        ) : connected && clubs === 0 ? (
          <Link href="/club" asChild>
            <Pressable style={styles.organize}>
              <Icon icon={Trophy} size={14} color={colors.blanc} />
              <Text style={styles.organizeText}>{t('nav.organise')}</Text>
            </Pressable>
          </Link>
        ) : null}
        {accountButton}
      </View>
      <View style={styles.grow}>{children}</View>
    </View>
  )
}

const noOutline = { outlineStyle: 'none' } as object

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  bar: {
    height: 68,
    backgroundColor: colors.menu,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 28,
  },
  logoLink: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { fontFamily: fonts.display, fontSize: 28, color: colors.blanc },
  logoPhone: { fontSize: 24 },
  tag: {
    fontFamily: fonts.monoBold,
    fontSize: 10,
    letterSpacing: 0.8,
    color: colors.blanc,
    borderWidth: 1.5,
    borderColor: colors.blanc,
    paddingHorizontal: 5,
    paddingVertical: 3,
  },
  tabs: { flexDirection: 'row', alignSelf: 'stretch', marginLeft: 12 },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14 },
  tabHover: { backgroundColor: 'rgba(0,0,0,0.2)' },
  tabOn: { borderBottomWidth: 4, borderColor: colors.blanc },
  tabText: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.blanc },
  tabTextOn: { fontFamily: fonts.monoBold },
  grow: { flex: 1 },
  search: {
    width: 250,
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.5)',
    paddingHorizontal: 10,
  },
  searchPhone: { width: '100%' },
  searchFocus: { borderColor: colors.blanc },
  searchInput: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    color: colors.blanc,
    fontFamily: fonts.monoMedium,
    fontSize: 13,
  },
  box: {
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.5)',
    paddingHorizontal: 8,
  },
  boxText: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.blanc },
  space: { flexDirection: 'row', height: 38, borderWidth: 1.5, borderColor: colors.blanc },
  spaceCell: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12 },
  spaceOn: { backgroundColor: colors.blanc },
  spaceText: { fontFamily: fonts.display, fontSize: 15, color: colors.blanc },
  spaceTextOn: { color: colors.encre },
  organize: {
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderColor: colors.blanc,
    paddingHorizontal: 12,
  },
  organizeText: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.blanc },
  account: {
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingRight: 6,
    backgroundColor: colors.blanc,
  },
  initials: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.blanc,
  },
  initialsText: { fontFamily: fonts.display, fontSize: 16, color: colors.piste },
  login: {
    height: 38,
    justifyContent: 'center',
    paddingHorizontal: 14,
    backgroundColor: colors.blanc,
  },
  loginText: { fontFamily: fonts.display, fontSize: 16, color: colors.encre },
  barPhone: { backgroundColor: colors.menu },
  rowPhone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    paddingHorizontal: 16,
  },
  iconBox: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.5)',
  },
  searchRow: { paddingHorizontal: 16, paddingBottom: 12 },
  tabsPhone: { flexDirection: 'row', borderTopWidth: 1.5, borderColor: 'rgba(255,255,255,0.25)' },
  tabPhone: { flex: 1, alignItems: 'center', gap: 5, paddingTop: 8, paddingBottom: 9 },
  tabPhoneText: { fontFamily: fonts.monoMedium, fontSize: 11, color: colors.blanc },
})
