import { colors, fonts } from '@padelja/design-system'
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

export type RailItem = { label: string; href: Href; selected: boolean }

/**
 * Rail bleu des écrans bureau (maquettes Web) : logo, bloc titre (tournoi ou espace JA),
 * navigation numérotée, pied facultatif (avancement du tournoi).
 */
export function Rail({
  title,
  info,
  titleHref,
  items,
  footer,
}: {
  title: string
  info?: string
  titleHref?: Href
  items: RailItem[]
  footer?: ReactNode
}) {
  const block = (
    <>
      <Text style={styles.title}>{title}</Text>
      {info ? <Text style={styles.info}>{info}</Text> : null}
    </>
  )
  return (
    <View style={styles.rail}>
      <View style={styles.brand}>
        <Text style={styles.logo}>PADEL JA</Text>
        <Text style={styles.version}>V1</Text>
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
      <ScrollView style={styles.nav} contentContainerStyle={styles.navContent}>
        {items.map((item, i) => (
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
            <Text style={[styles.itemNo, item.selected && styles.itemTextOn]}>
              {String(i + 1).padStart(2, '0')}
            </Text>
            <Text style={[styles.itemLabel, item.selected && styles.itemTextOn]}>{item.label}</Text>
          </HoverLink>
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

const RAIL_HOVER = '#005a99'

export const railText = StyleSheet.create({
  value: { fontFamily: fonts.display, fontSize: 40, color: colors.blanc },
  info: { fontFamily: fonts.monoMedium, fontSize: 12, lineHeight: 17, color: colors.blanc },
})

const styles = StyleSheet.create({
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
  block: {
    padding: 20,
    paddingHorizontal: 22,
    gap: 8,
    borderBottomWidth: 1.5,
    borderBottomColor: colors.blanc,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 32,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  info: {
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
  footer: {
    padding: 20,
    paddingHorizontal: 22,
    gap: 6,
    borderTopWidth: 1.5,
    borderTopColor: colors.blanc,
  },
})
