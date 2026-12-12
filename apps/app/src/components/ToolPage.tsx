import { colors, fonts, Header, Kicker, rules, Title } from '@padelja/design-system'
import type { ReactNode } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { BackLink, PageHeader, useDesktop } from '@/components/WebShell'

type Back = { label: string; onPress: () => void }

/**
 * Gabarit des pages ouvertes depuis les outils du club (ligues, circuits, animations, écrans TV,
 * réseau) : bouton retour en tête, titre, actions à droite (bureau) ou dessous (téléphone).
 * `wide` : le contenu gère ses marges (tableaux, colonnes) au lieu d'être centré.
 */
export function ToolPage({
  back,
  kicker,
  title,
  actions,
  children,
  wide = true,
}: {
  back: Back
  kicker?: string
  title: string
  actions?: ReactNode
  children: ReactNode
  wide?: boolean
}) {
  const desktop = useDesktop()
  if (desktop)
    return (
      <View style={styles.page}>
        <PageHeader kicker={kicker} title={title} back={back}>
          {actions}
        </PageHeader>
        {wide ? (
          <View style={styles.fill}>{children}</View>
        ) : (
          <ScrollView contentContainerStyle={styles.deskNarrow}>{children}</ScrollView>
        )}
      </View>
    )
  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.phone}>
        <BackLink label={back.label} onPress={back.onPress} />
        <Header>
          {kicker ? <Kicker>{kicker.toUpperCase()}</Kicker> : null}
          <Title>{title}</Title>
        </Header>
        {actions ? <View style={styles.phoneActions}>{actions}</View> : null}
        {children}
      </ScrollView>
    </SafeAreaView>
  )
}

export type Column = { label: string; width?: number }
export type Row = { key: string; cells: ReactNode[]; onPress?: () => void }

/**
 * Tableau des pages d'outils : une ligne par élément, cliquable. Sur téléphone, chaque ligne
 * devient une carte (première cellule en titre, les autres dessous).
 */
export function ToolTable({
  columns,
  rows,
  empty,
}: {
  columns: Column[]
  rows: Row[]
  empty?: string
}) {
  const desktop = useDesktop()
  const cellStyle = (c: Column | undefined) =>
    c?.width ? { width: c.width } : { flex: 1, minWidth: 0 }
  if (!rows.length) return empty ? <Text style={styles.empty}>{empty}</Text> : null
  if (!desktop)
    return (
      <View style={styles.cards}>
        {rows.map((r) => (
          <Pressable
            key={r.key}
            onPress={r.onPress}
            disabled={!r.onPress}
            accessibilityRole={r.onPress ? 'link' : undefined}
            style={styles.card}
          >
            {r.cells}
          </Pressable>
        ))}
      </View>
    )
  return (
    <View>
      <View style={[styles.row, styles.head]}>
        {columns.map((c, i) => (
          <View key={c.label || i} style={cellStyle(c)}>
            <Text style={styles.headText}>{c.label.toUpperCase()}</Text>
          </View>
        ))}
      </View>
      {rows.map((r) => (
        <Pressable
          key={r.key}
          onPress={r.onPress}
          disabled={!r.onPress}
          accessibilityRole={r.onPress ? 'link' : undefined}
          style={({ hovered }) => [styles.row, styles.line, hovered && r.onPress && styles.hover]}
        >
          {r.cells.map((cell, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: colonnes fixes du tableau
            <View key={i} style={cellStyle(columns[i])}>
              {cell}
            </View>
          ))}
        </Pressable>
      ))}
    </View>
  )
}

/** Textes des cellules : nom en Anton, donnée en Plex Mono. */
export const cell = StyleSheet.create({
  name: {
    fontFamily: fonts.display,
    fontSize: 22,
    lineHeight: 26,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  data: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.encre },
  muted: { fontFamily: fonts.monoMedium, fontSize: 12, color: colors.grisTexte },
})

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  fill: { flex: 1, minHeight: 0 },
  deskNarrow: { padding: 32, gap: 16, maxWidth: 960 },
  phone: { padding: 20, gap: 14 },
  phoneActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 32 },
  head: { paddingVertical: 10, borderBottomWidth: rules.ligne, borderColor: colors.encre },
  headText: {
    fontFamily: fonts.monoBold,
    fontSize: 11,
    letterSpacing: 0.5,
    color: colors.grisTexte,
  },
  line: {
    minHeight: 64,
    paddingVertical: 10,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
  },
  hover: { backgroundColor: colors.blanc },
  cards: { gap: 10 },
  card: {
    gap: 6,
    padding: 14,
    borderWidth: rules.ligne,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
  },
  empty: { fontFamily: fonts.mono, fontSize: 14, color: colors.grisTexte, padding: 32 },
})
