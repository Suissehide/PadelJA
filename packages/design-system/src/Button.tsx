import { Pressable, type PressableProps, StyleSheet, Text, View } from 'react-native'
import { ArrowRight, GLYPH_ICONS, Icon, type LucideIcon } from './Icon'
import { useTheme } from './theme'
import { fonts, touch } from './tokens'

/**
 * « alerte » : action destructrice confirmée (désister, déclarer forfait).
 * « blanc » : sur un aplat bleu piste (offre Club Pro, menu du club).
 */
export type ButtonVariant = 'noir' | 'bleu' | 'blanc' | 'alerte' | 'contour' | 'discret'

type Props = {
  label: string
  onPress?: () => void
  variant?: ButtonVariant
  /** Ajoute une flèche Lucide après le libellé. */
  arrow?: boolean
  /** Icône Lucide avant le libellé (« ← Retour », « Verrouiller »). */
  icon?: LucideIcon
  /** Icône Lucide après le libellé (lien externe, menu déroulant). */
  iconRight?: LucideIcon
  disabled?: boolean
} & Omit<PressableProps, 'style' | 'children' | 'onPress' | 'disabled'>

/**
 * Bouton PJ-Bouton : 52 px de haut, angles droits, Anton en capitales.
 * Les autres props vont au Pressable : dans <Link href asChild>, le bouton devient un vrai lien
 * (adresse au survol, ouverture dans un nouvel onglet).
 */
export function Button({
  label,
  onPress,
  variant = 'noir',
  arrow,
  icon,
  iconRight,
  disabled,
  ...rest
}: Props) {
  const c = useTheme()
  // Texte sur aplat : couleur du fond (blanc cassé le jour, noir la nuit)
  const fill = {
    noir: c.encre,
    bleu: c.piste,
    blanc: c.blanc,
    alerte: c.alerte,
    contour: undefined,
    discret: undefined,
  }[variant]
  return (
    <Pressable
      accessibilityRole="button"
      {...rest}
      onPress={onPress}
      disabled={disabled}
      // hovered : react-native-web uniquement (absent des types RN)
      style={(state) => {
        const { pressed, hovered } = state as typeof state & { hovered?: boolean }
        return [
          styles.base,
          styles[variant],
          fill && { backgroundColor: fill },
          variant === 'contour' && { borderColor: c.encre },
          (pressed || hovered) && variant === 'noir' && { backgroundColor: '#333333' },
          (pressed || hovered) && variant === 'bleu' && { backgroundColor: c.pisteHover },
          (pressed || hovered) && variant === 'blanc' && { opacity: 0.9 },
          (pressed || hovered) && variant === 'alerte' && { opacity: 0.88 },
          (pressed || hovered) && variant === 'contour' && { backgroundColor: c.encre },
          disabled && { opacity: 0.4 },
        ]
      }}
    >
      {(state) => {
        const { hovered } = state as typeof state & { hovered?: boolean }
        const inverted = variant === 'contour' && (hovered || state.pressed)
        const ink = (fill && variant !== 'blanc') || inverted ? c.papier : c.encre
        const size = variant === 'discret' ? 15 : 19
        const after = iconRight ?? (arrow ? ArrowRight : undefined)
        return (
          <View style={styles.inner}>
            {icon ? <Icon icon={icon} size={size} color={ink} /> : null}
            <Text
              style={[
                styles.label,
                variant === 'discret' ? styles.labelDiscret : null,
                { color: ink },
              ]}
            >
              {label}
            </Text>
            {after ? <Icon icon={after} size={size} color={ink} /> : null}
          </View>
        )
      }}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  base: {
    minHeight: 52,
    minWidth: touch,
    paddingHorizontal: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noir: {},
  bleu: {},
  blanc: {},
  alerte: {},
  contour: { borderWidth: 2 },
  discret: { paddingHorizontal: 4 },
  label: {
    fontFamily: fonts.display,
    fontSize: 20,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  inner: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  icon: { borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  iconText: { fontFamily: fonts.monoBold, fontSize: 14 },
  link: { fontFamily: fonts.monoBold, fontSize: 12, textDecorationLine: 'underline' },
  labelDiscret: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    textDecorationLine: 'underline',
    letterSpacing: 0.5,
  },
})

/**
 * Bouton carré à icône Lucide (précédent, suivant, fermer) : 34 px cadré, ou plein à l'encre pour fermer.
 * Un ancien symbole texte (« ↑ », « ✕ ») est remplacé par son icône.
 * Le libellé accessible est obligatoire, le symbole seul ne dit rien à un lecteur d'écran.
 */
export function IconButton({
  icon,
  label,
  onPress,
  variant = 'contour',
  size = 34,
  disabled,
}: {
  icon: LucideIcon | string
  label: string
  onPress: () => void
  variant?: 'contour' | 'noir'
  size?: number
  disabled?: boolean
}) {
  const c = useTheme()
  const full = variant === 'noir'
  const glyph = typeof icon === 'string' ? GLYPH_ICONS[icon] : icon
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      style={(state) => {
        const { hovered } = state as typeof state & { hovered?: boolean }
        return [
          styles.icon,
          { width: size, height: size, borderColor: c.encre },
          full ? { backgroundColor: c.encre } : { backgroundColor: hovered ? c.papier : c.blanc },
          full && hovered && { backgroundColor: '#333333' },
          disabled && { opacity: 0.35 },
        ]
      }}
    >
      {glyph ? (
        <Icon icon={glyph} size={Math.round(size * 0.5)} color={full ? c.papier : c.encre} />
      ) : (
        <Text style={[styles.iconText, { color: full ? c.papier : c.encre }]}>
          {icon as string}
        </Text>
      )}
    </Pressable>
  )
}

/** Lien d'action dans un texte ou une carte (« Remplacer le joueur », « Encaisser ») : mono souligné. */
export function TextLink({
  label,
  onPress,
  tone = 'encre',
  disabled,
}: {
  label: string
  onPress: () => void
  tone?: 'encre' | 'piste' | 'alerte'
  disabled?: boolean
}) {
  const c = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      hitSlop={10}
      style={disabled ? { opacity: 0.4 } : null}
    >
      {(state) => {
        const { hovered } = state as typeof state & { hovered?: boolean }
        return (
          <Text
            style={[
              styles.link,
              { color: c[tone] },
              hovered && { textDecorationStyle: 'double' as const },
            ]}
          >
            {label}
          </Text>
        )
      }}
    </Pressable>
  )
}
