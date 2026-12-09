import { Pressable, StyleSheet, Text } from 'react-native'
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
}

/** Bouton PJ-Bouton : 52 px de haut, angles droits, Anton en capitales. */
export function Button({ label, onPress, variant = 'noir', arrow, disabled }: Props) {
  const c = useTheme()
  // Texte sur aplat : couleur du fond (blanc cassé le jour, noir la nuit)
  const fill = { noir: c.encre, bleu: c.piste, contour: undefined, discret: undefined }[variant]
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.base,
        styles[variant],
        fill && { backgroundColor: fill },
        variant === 'contour' && { borderColor: c.encre },
        pressed && variant === 'noir' && { opacity: 0.85 },
        pressed && variant === 'bleu' && { backgroundColor: c.pisteHover },
        disabled && { opacity: 0.4 },
      ]}
    >
      <Text
        style={[
          styles.label,
          variant === 'discret' ? styles.labelDiscret : null,
          { color: fill ? c.papier : c.encre },
        ]}
      >
        {arrow ? `${label}  →` : label}
      </Text>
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
