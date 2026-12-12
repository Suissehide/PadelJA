import {
  type StyleProp,
  StyleSheet,
  Text,
  type TextProps,
  View,
  type ViewProps,
  type ViewStyle,
} from 'react-native'
import { useTheme } from './theme'
import { fonts, rules } from './tokens'

type Palette = ReturnType<typeof useTheme>

/** Fabrique un texte typé du design system : style de base + couleur du thème, style local en dernier. */
function textStyle(base: object, color: (c: Palette) => string) {
  // biome-ignore lint/correctness/noComponentHookFactories: appelée une seule fois par composant, au niveau du module
  return function Styled({ style, ...props }: TextProps) {
    const c = useTheme()
    return <Text {...props} style={[base, { color: color(c) }, style]} />
  }
}

const t = StyleSheet.create({
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7 },
  title: { fontFamily: fonts.display, fontSize: 56, lineHeight: 58, textTransform: 'uppercase' },
  h2: { fontFamily: fonts.monoBold, fontSize: 13, letterSpacing: 0.7, marginTop: 12 },
  section: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    letterSpacing: 0.7,
    marginTop: 8,
    borderBottomWidth: rules.ligne,
    paddingBottom: 8,
  },
  label: { fontFamily: fonts.monoMedium, fontSize: 14 },
  meta: { fontFamily: fonts.mono, fontSize: 13 },
  error: { fontFamily: fonts.monoMedium, fontSize: 13 },
  header: { borderBottomWidth: rules.section, paddingBottom: 12, gap: 6 },
})

/** Surtitre en mono gras capitales grises (« 3 POULES · 12 PAIRES »). */
export const Kicker = textStyle(t.kicker, (c) => c.grisTexte)
/** Titre d'écran en Anton 56. */
export const Title = textStyle(t.title, (c) => c.encre)
/** Intertitre de bloc en mono gras. */
export const H2 = textStyle(t.h2, (c) => c.encre)
/** Intertitre de section gris, souligné d'un filet. */
export const SectionTitle = function SectionTitle({ style, ...props }: TextProps) {
  const c = useTheme()
  return (
    <Text {...props} style={[t.section, { color: c.grisTexte, borderColor: c.encre }, style]} />
  )
}
/** Texte courant en mono medium encre. */
export const Label = textStyle(t.label, (c) => c.encre)
/** Texte secondaire gris. */
export const Meta = textStyle(t.meta, (c) => c.grisTexte)
/** Message d'erreur en orange alerte. */
export const ErrorText = textStyle(t.error, (c) => c.alerte)

/** En-tête d'écran : bloc fermé par le filet de section (surtitre, titre, actions). */
export function Header({ style, ...props }: ViewProps & { style?: StyleProp<ViewStyle> }) {
  const c = useTheme()
  return <View {...props} style={[t.header, { borderColor: c.encre }, style]} />
}

const box = StyleSheet.create({
  card: { borderWidth: rules.ligne, padding: 12, gap: 6 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: rules.ligne,
    paddingVertical: 10,
  },
})

/** Bloc encadré d'un filet (une paire, une piste, un tournoi). */
export function Card({ style, ...props }: ViewProps & { style?: StyleProp<ViewStyle> }) {
  const c = useTheme()
  return <View {...props} style={[box.card, { borderColor: c.encre }, style]} />
}

/** Ligne de liste : éléments en ligne, filet dessous. */
export function ListRow({ style, ...props }: ViewProps & { style?: StyleProp<ViewStyle> }) {
  const c = useTheme()
  return <View {...props} style={[box.row, { borderColor: c.encre }, style]} />
}
