import { StyleSheet, Text, View } from 'react-native'
import { IconButton } from './Button'
import { useTheme } from './theme'
import { fonts } from './tokens'

/**
 * Compteur − valeur + : pour un nombre entier borné qui change pas à pas
 * (colonnes du plan, places bloquées…). Prend effet tout de suite, sans bouton Enregistrer.
 */
export function Stepper({
  value,
  onChange,
  label,
  min = 0,
  max = Number.POSITIVE_INFINITY,
  size = 32,
  disabled,
}: {
  value: number
  onChange: (value: number) => void
  /** Libellé court devant le compteur (« COLONNES ») ; aussi lu par les lecteurs d'écran. */
  label: string
  min?: number
  max?: number
  /** Côté des boutons − et +. */
  size?: number
  disabled?: boolean
}) {
  const c = useTheme()
  const name = label.toLowerCase()
  return (
    <View style={styles.row} accessibilityLabel={`${label} : ${value}`}>
      <Text style={[styles.label, { color: c.grisTexte }]}>{label}</Text>
      <IconButton
        icon="−"
        label={`Moins de ${name}`}
        size={size}
        onPress={() => onChange(Math.max(min, value - 1))}
        disabled={disabled || value <= min}
      />
      <Text style={[styles.value, { color: c.encre }]} accessibilityLiveRegion="polite">
        {value}
      </Text>
      <IconButton
        icon="+"
        label={`Plus de ${name}`}
        size={size}
        onPress={() => onChange(Math.min(max, value + 1))}
        disabled={disabled || value >= max}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { fontFamily: fonts.monoMedium, fontSize: 12, marginRight: 2 },
  value: { fontFamily: fonts.monoBold, fontSize: 15, minWidth: 24, textAlign: 'center' },
})
