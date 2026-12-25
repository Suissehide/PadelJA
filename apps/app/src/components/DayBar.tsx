import {
  Check,
  colors,
  Ellipsis,
  fonts,
  Icon,
  LayoutGrid,
  ListOrdered,
  type LucideIcon,
  rules,
} from '@padelja/design-system'
import { type Href, router } from 'expo-router'
import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { tr } from '@/lib/i18n'

/** Écrans du jour J qui gardent la barre du bas sur téléphone (« tournoi » = menu du tournoi). */
export const DAY_ROUTES = new Set(['pointage', 'terrains', 'planning', 'tournoi'])

const TABS: { route: string; label: string; icon: LucideIcon; href: (id: string) => Href }[] = [
  {
    route: 'pointage',
    get label() {
      return tr('ja.pointage')
    },
    icon: Check,
    href: (id) => ({ pathname: '/pointage/[id]', params: { id } }),
  },
  {
    route: 'terrains',
    get label() {
      return tr('ja.terrains')
    },
    icon: LayoutGrid,
    href: (id) => ({ pathname: '/terrains/[id]', params: { id } }),
  },
  {
    route: 'planning',
    get label() {
      return tr('ja.planning')
    },
    icon: ListOrdered,
    href: (id) => ({ pathname: '/planning/[id]', params: { id } }),
  },
  {
    route: 'tournoi',
    get label() {
      return tr('dayBar.menu')
    },
    icon: Ellipsis,
    href: (id) => ({ pathname: '/tournoi/[id]', params: { id } }),
  },
]

/**
 * Téléphone, tournoi en cours : barre du bas Pointage · Terrains · Planning · Menu, pour passer
 * d'un écran du jour J à l'autre en un geste. « Menu » ouvre le menu complet du tournoi.
 */
export function DayLayout({
  tournamentId,
  route,
  children,
}: {
  tournamentId: string
  route: string
  children: ReactNode
}) {
  const insets = useSafeAreaInsets()
  return (
    <View style={styles.page}>
      <View style={styles.content}>{children}</View>
      <View
        accessibilityRole="tablist"
        style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 6) }]}
      >
        {TABS.map((t) => {
          const on = t.route === route
          return (
            <Pressable
              key={t.route}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={t.label}
              onPress={() => (on ? null : router.replace(t.href(tournamentId)))}
              style={[styles.tab, on && styles.tabOn]}
            >
              <Icon icon={t.icon} size={20} color={on ? colors.blanc : colors.encre} />
              <Text style={[styles.label, on && styles.textOn]}>{t.label}</Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { flex: 1, minHeight: 0 },
  bar: {
    flexDirection: 'row',
    borderTopWidth: rules.section - 1,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
  },
  tab: { flex: 1, minHeight: 58, alignItems: 'center', justifyContent: 'center', gap: 3 },
  tabOn: { backgroundColor: colors.piste },
  label: {
    fontFamily: fonts.display,
    fontSize: 15,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  textOn: { color: colors.blanc },
})
