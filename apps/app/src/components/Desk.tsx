import { colors, fonts } from '@padelja/design-system'
import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, type TextStyle, View, type ViewStyle } from 'react-native'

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

/** Étiquette de statut : en jeu (contour blanc), appelé (noir), retard (rouge), à l'heure (contour). */
export function Tag({ label, tone }: { label: string; tone: Tone }) {
  return (
    <View style={[styles.tag, tagStyles[tone]]}>
      <Text
        style={[
          styles.tagText,
          tone === 'live' || tone === 'called' || tone === 'late' || tone === 'piste'
            ? styles.tagOn
            : null,
          tone === 'done' && styles.tagDone,
        ]}
      >
        {tone === 'live' ? '● ' : ''}
        {label.toUpperCase()}
      </Text>
    </View>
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
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ hovered }) => [
        styles.button,
        buttonStyles[tone],
        hovered && !disabled && buttonHover[tone],
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.buttonText, tone !== 'contour' && styles.tagOn]}>
        {label.toUpperCase()}
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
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
  tag: { alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 5, borderWidth: 1.5 },
  tagText: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.encre },
  tagOn: { color: colors.blanc },
  tagDone: { color: colors.grisTexte },
  button: {
    height: 52,
    paddingHorizontal: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  buttonText: { fontFamily: fonts.display, fontSize: 22, color: colors.encre },
  disabled: { opacity: 0.4 },
})

const tagStyles = StyleSheet.create({
  live: { borderColor: colors.blanc },
  called: { backgroundColor: colors.encre, borderColor: colors.encre },
  late: { backgroundColor: colors.alerte, borderColor: colors.alerte },
  ok: { borderColor: colors.encre },
  done: { borderColor: 'transparent', paddingHorizontal: 0 },
  plain: { borderColor: colors.encre },
  piste: { backgroundColor: colors.piste, borderColor: colors.piste },
})
const buttonStyles = StyleSheet.create({
  encre: { backgroundColor: colors.encre, borderColor: colors.encre },
  piste: { backgroundColor: colors.piste, borderColor: colors.piste },
  contour: { borderColor: colors.encre },
})
const buttonHover = StyleSheet.create({
  encre: { backgroundColor: colors.piste, borderColor: colors.piste },
  piste: { backgroundColor: colors.pisteHover, borderColor: colors.pisteHover },
  contour: { backgroundColor: colors.grisFond },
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
