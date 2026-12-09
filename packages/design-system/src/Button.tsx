import { Pressable, StyleSheet, Text } from 'react-native'
import { colors, fonts } from './tokens'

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
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.base,
        styles[variant],
        pressed && variant === 'noir' && { backgroundColor: '#333' },
        pressed && variant === 'bleu' && { backgroundColor: colors.pisteHover },
        disabled && { opacity: 0.4 },
      ]}
    >
      <Text
        style={[
          styles.label,
          variant === 'discret' ? styles.labelDiscret : null,
          variant === 'contour' && styles.labelEncre,
        ]}
      >
        {arrow ? `${label}  →` : label}
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  base: { height: 52, paddingHorizontal: 22, alignItems: 'center', justifyContent: 'center' },
  noir: { backgroundColor: colors.encre },
  bleu: { backgroundColor: colors.piste },
  contour: { borderWidth: 2, borderColor: colors.encre },
  discret: { paddingHorizontal: 4 },
  label: {
    fontFamily: fonts.display,
    fontSize: 20,
    letterSpacing: 0.4,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  labelEncre: { color: colors.encre },
  labelDiscret: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    color: colors.encre,
    textDecorationLine: 'underline',
    letterSpacing: 0.5,
  },
})
