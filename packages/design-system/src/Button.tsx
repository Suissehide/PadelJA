import { Pressable, type PressableProps, StyleSheet, Text } from 'react-native'
import { useTheme } from './theme'
import { fonts, touch } from './tokens'

export type ButtonVariant = 'noir' | 'bleu' | 'contour' | 'discret'

type Props = {
  label: string
  onPress?: () => void
  variant?: ButtonVariant
  /** Ajoute « → » après le libellé. */
  arrow?: boolean
  disabled?: boolean
} & Omit<PressableProps, 'style' | 'children' | 'onPress' | 'disabled'>

/**
 * Bouton PJ-Bouton : 52 px de haut, angles droits, Anton en capitales.
 * Les autres props vont au Pressable : dans <Link href asChild>, le bouton devient un vrai lien
 * (adresse au survol, ouverture dans un nouvel onglet).
 */
export function Button({ label, onPress, variant = 'noir', arrow, disabled, ...rest }: Props) {
  const c = useTheme()
  // Texte sur aplat : couleur du fond (blanc cassé le jour, noir la nuit)
  const fill = { noir: c.encre, bleu: c.piste, contour: undefined, discret: undefined }[variant]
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
          (pressed || hovered) && variant === 'contour' && { backgroundColor: c.encre },
          disabled && { opacity: 0.4 },
        ]
      }}
    >
      {(state) => {
        const { hovered } = state as typeof state & { hovered?: boolean }
        const inverted = variant === 'contour' && (hovered || state.pressed)
        return (
          <Text
            style={[
              styles.label,
              variant === 'discret' ? styles.labelDiscret : null,
              { color: fill || inverted ? c.papier : c.encre },
            ]}
          >
            {arrow ? `${label}  →` : label}
          </Text>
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
  contour: { borderWidth: 2 },
  discret: { paddingHorizontal: 4 },
  label: {
    fontFamily: fonts.display,
    fontSize: 20,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  labelDiscret: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    textDecorationLine: 'underline',
    letterSpacing: 0.5,
  },
})
