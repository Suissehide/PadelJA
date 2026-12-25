import { ArrowLeft, colors, fonts, Icon } from '@padelja/design-system'
import { type Href, Link } from 'expo-router'
import { type ReactNode, useState } from 'react'
import {
  Pressable,
  ScrollView,
  type StyleProp,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native'
import { tr } from '@/lib/i18n'

export type RailItem = { label: string; href: Href; selected: boolean }

/**
 * Menu du tournoi (maquette PJ-Rail) : retour à la liste, bloc blanc au nom du tournoi,
 * rubriques rangées par moment (avant, jour J, après, réglages), avancement en pied.
 */
export function Rail({
  title,
  status,
  info,
  titleHref,
  groups,
  footer,
}: {
  title: string
  status?: string
  info?: string
  titleHref?: Href
  groups: { label: string; items: RailItem[] }[]
  footer?: ReactNode
}) {
  const block = (
    <>
      {status ? (
        <Text style={styles.status}>{tr('rail.tournoi', { name: status.toUpperCase() })}</Text>
      ) : null}
      <Text style={styles.title} numberOfLines={2}>
        {title}
      </Text>
      {info ? <Text style={styles.info}>{info}</Text> : null}
    </>
  )
  return (
    <View style={styles.rail}>
      <View style={styles.head}>
        <View style={styles.backWrap}>
          <HoverLink
            href="/"
            role="link"
            selected={false}
            style={(hovered) => [styles.back, hovered && styles.itemHover]}
          >
            <Icon icon={ArrowLeft} size={15} color={colors.blanc} />
            <Text style={styles.backLabel}>{tr('ja.tousTournois')}</Text>
          </HoverLink>
        </View>
        {titleHref ? (
          <Link href={titleHref} asChild>
            <Pressable style={styles.block} accessibilityRole="link">
              {block}
            </Pressable>
          </Link>
        ) : (
          <View style={styles.block}>{block}</View>
        )}
      </View>
      <ScrollView style={styles.nav} contentContainerStyle={styles.navContent}>
        {groups.map((g, i) => (
          <View key={g.label} style={i > 0 && styles.groupSep}>
            {g.label ? <Text style={styles.group}>{g.label}</Text> : null}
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
                <Text style={[styles.itemLabel, item.selected && styles.itemTextOn]}>
                  {item.label}
                </Text>
              </HoverLink>
            ))}
          </View>
        ))}
      </ScrollView>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </View>
  )
}

/**
 * Lien avec survol : sur le web, Link asChild ne transmet pas un style fonction de Pressable,
 * on garde donc l'état ici et on passe un style simple.
 */
export function HoverLink({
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

export const RAIL_HOVER = colors.menuHover
/** Largeur des menus latéraux bleus (tournoi et club). */
export const MENU_WIDTH = 272

export const railText = StyleSheet.create({
  value: { fontFamily: fonts.display, fontSize: 36, lineHeight: 38, color: colors.blanc },
  info: { fontFamily: fonts.monoMedium, fontSize: 12, lineHeight: 17, color: colors.blanc },
})

const styles = StyleSheet.create({
  rail: { width: MENU_WIDTH, height: '100%', backgroundColor: colors.menu },
  head: {},
  backWrap: { padding: 12 },
  back: {
    height: 40,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.blanc,
  },
  backLabel: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.blanc },
  block: {
    flex: 1,
    backgroundColor: colors.blanc,
    paddingVertical: 10,
    paddingHorizontal: 20,
    justifyContent: 'center',
    gap: 6,
  },
  status: {
    alignSelf: 'flex-start',
    fontFamily: fonts.monoBold,
    fontSize: 11,
    color: colors.blanc,
    backgroundColor: colors.piste,
    borderWidth: 1.5,
    borderColor: colors.blanc,
    paddingVertical: 5,
    paddingHorizontal: 7,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 26,
    lineHeight: 28,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  info: { fontFamily: fonts.monoMedium, fontSize: 12, lineHeight: 17, color: '#333333' },
  nav: { flex: 1, minHeight: 0 },
  navContent: { paddingVertical: 6 },
  groupSep: {
    marginTop: 4,
    borderTopWidth: 1.5,
    borderTopColor: 'rgba(255,255,255,0.35)',
  },
  group: {
    paddingTop: 10,
    paddingBottom: 4,
    paddingHorizontal: 20,
    fontFamily: fonts.monoBold,
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: '#D6E6F5',
  },
  item: { height: 28, justifyContent: 'center', paddingHorizontal: 20 },
  itemOn: { backgroundColor: colors.blanc },
  itemHover: { backgroundColor: RAIL_HOVER },
  itemLabel: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.blanc },
  itemTextOn: { color: '#00599C', fontFamily: fonts.monoBold },
  footer: {
    paddingVertical: 16,
    paddingHorizontal: 20,
    gap: 6,
    borderTopWidth: 1.5,
    borderTopColor: colors.blanc,
  },
})
