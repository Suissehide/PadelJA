import { Button, colors, fonts, type MatchStatus, Status } from '@padelja/design-system'
import type { ReactNode } from 'react'
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  type TextStyle,
  View,
  type ViewStyle,
} from 'react-native'

/**
 * Briques des écrans bureau (maquettes Web) : tableau à colonnes fixes, étiquette de statut,
 * bouton plein ou contour, panneau latéral. Les écrans téléphone gardent leurs propres styles.
 */

export type Column = { label: string; width?: number; flex?: number; align?: 'right' }

export function TableHead({ columns }: { columns: Column[] }) {
  return (
    <View style={styles.head}>
      {columns.map((c) => (
        <Text key={c.label} style={[styles.headCell, cell(c)]}>
          {c.label.toUpperCase()}
        </Text>
      ))}
    </View>
  )
}

export function TableRow({
  columns,
  children,
  live,
  onPress,
}: {
  columns: Column[]
  children: ReactNode[]
  /** Ligne en bleu (match en jeu, qualifiés). */
  live?: boolean
  onPress?: () => void
}) {
  const content = children.map((child, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: colonnes fixes
    <View key={i} style={[styles.cell, cell(columns[i])]}>
      {child}
    </View>
  ))
  if (!onPress) return <View style={[styles.row, live && styles.rowLive]}>{content}</View>
  return (
    <Pressable
      onPress={onPress}
      style={({ hovered }) => [styles.row, live ? styles.rowLive : hovered && styles.rowHover]}
    >
      {content}
    </Pressable>
  )
}

const cell = (c?: Column): ViewStyle & TextStyle =>
  c?.width
    ? { width: c.width, textAlign: c.align }
    : { flex: c?.flex ?? 1, minWidth: 0, textAlign: c?.align }

/** Textes d'une ligne : grand (Anton), bleu piste, petit libellé. */
export const desk = StyleSheet.create({
  big: { fontFamily: fonts.display, fontSize: 52, lineHeight: 56, color: colors.encre },
  bigPiste: { fontFamily: fonts.display, fontSize: 52, lineHeight: 56, color: colors.piste },
  pair: {
    fontFamily: fonts.display,
    fontSize: 28,
    lineHeight: 32,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  score: { fontFamily: fonts.display, fontSize: 34, lineHeight: 38, color: colors.encre },
  data: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.encre },
  small: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    color: colors.grisTexte,
    textTransform: 'uppercase',
  },
  onLive: { color: colors.blanc },
  h2: {
    fontFamily: fonts.display,
    fontSize: 40,
    lineHeight: 44,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  label: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  body: { fontFamily: fonts.mono, fontSize: 13, lineHeight: 20, color: colors.encre },
  /** Corps de page : colonne principale et panneau latéral. */
  columns: { flex: 1, flexDirection: 'row' },
  main: { flex: 1, minWidth: 0 },
  side: { width: 400, padding: 28, gap: 16, borderLeftWidth: 1.5, borderColor: colors.encre },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    paddingHorizontal: 32,
    paddingVertical: 20,
    borderTopWidth: 1.5,
    borderColor: colors.encre,
  },
})

type Tone = 'live' | 'called' | 'late' | 'ok' | 'done' | 'plain' | 'piste'
const TONE_STATUS: Record<Tone, MatchStatus> = {
  live: 'direct',
  piste: 'direct',
  called: 'appele',
  late: 'retard',
  ok: 'attente',
  plain: 'attente',
  done: 'termine',
}

/** Étiquette de statut des tableaux bureau : le composant Status (PJ-Statut) du design system. */
export function Tag({ label, tone }: { label: string; tone: Tone }) {
  return (
    <Status
      status={TONE_STATUS[tone]}
      label={`${tone === 'live' ? '● ' : ''}${label.toUpperCase()}`}
    />
  )
}

/** Bouton des en-têtes bureau : le composant Button (PJ-Bouton) du design system. */
/** Colonne de droite des pages bureau : défile quand son contenu dépasse la hauteur de l'écran. */
export function DeskSide({ children }: { children: ReactNode }) {
  return (
    <ScrollView style={styles.side} contentContainerStyle={styles.sideContent}>
      {children}
    </ScrollView>
  )
}

export function DeskButton({
  label,
  onPress,
  tone = 'encre',
  disabled,
}: {
  label: string
  onPress: () => void
  tone?: 'encre' | 'piste' | 'contour'
  disabled?: boolean
}) {
  const variant = { encre: 'noir', piste: 'bleu', contour: 'contour' } as const
  return <Button label={label} variant={variant[tone]} onPress={onPress} disabled={disabled} />
}

const styles = StyleSheet.create({
  side: { width: 400, flexGrow: 0, borderLeftWidth: 1.5, borderColor: colors.encre },
  // flexGrow : un espaceur flex: 1 pousse encore les derniers liens en bas quand tout tient
  sideContent: { flexGrow: 1, padding: 28, gap: 16 },
  head: {
    flexDirection: 'row',
    gap: 16,
    paddingHorizontal: 32,
    paddingVertical: 10,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  headCell: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.grisTexte },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    minHeight: 84,
    paddingHorizontal: 32,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderColor: colors.encre,
  },
  rowLive: { backgroundColor: colors.piste, borderColor: colors.papier },
  rowHover: { backgroundColor: colors.blanc },
  cell: { justifyContent: 'center' },
})

/** « Piste 3 » → « P3 » ; un nom libre (« Central ») reste entier, en plus petit. */
export const courtShort = (name: string) => name.replace(/^piste\s*/i, 'P').toUpperCase()
export function CourtLabel({ name, live }: { name: string; live?: boolean }) {
  const short = courtShort(name)
  return (
    <Text
      style={[
        desk.bigPiste,
        short.length > 3 && { fontSize: 26, lineHeight: 30 },
        live && desk.onLive,
      ]}
    >
      {short}
    </Text>
  )
}
