import { useState } from 'react'
import { StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native'
import { useTheme } from './theme'
import { fonts } from './tokens'

type Props = TextInputProps & {
  label: string
  error?: string | null
  /** Aide sous le champ (ex. « Garcia Hugo · 940 pts · licence valide »). */
  hint?: string | null
}

/** Libellé de champ (Plex Mono capitales) : aussi au-dessus d'un choix ou d'une liste. */
export function FieldLabel({ children }: { children: string }) {
  const c = useTheme()
  return <Text style={[styles.label, { color: c.encre }]}>{children.toUpperCase()}</Text>
}

/**
 * Champ PJ-Champ : libellé en Plex Mono capitales, cadre noir 2 px, fond blanc, erreur en orange.
 * Avec `multiline`, devient une zone de texte : hauteur libre (120 px minimum), marges intérieures
 * haut et bas, texte calé en haut.
 */
export function Field({ label, error, hint, style, onFocus, onBlur, ...input }: Props) {
  const c = useTheme()
  const [focus, setFocus] = useState(false)
  return (
    <View style={styles.wrap}>
      <FieldLabel>{label}</FieldLabel>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.grisClair}
        style={[
          styles.input,
          input.multiline && styles.area,
          { borderColor: error ? c.alerte : c.encre, backgroundColor: c.blanc, color: c.encre },
          focus && { outlineColor: c.piste, outlineWidth: 3, outlineStyle: 'solid' },
          style,
        ]}
        onFocus={(e) => {
          setFocus(true)
          onFocus?.(e)
        }}
        onBlur={(e) => {
          setFocus(false)
          onBlur?.(e)
        }}
        {...input}
      />
      {hint && !error ? <Text style={[styles.hint, { color: c.grisTexte }]}>{hint}</Text> : null}
      {error ? <Text style={[styles.error, { color: c.alerte }]}>{error}</Text> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  label: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7 },
  input: {
    height: 52,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    fontFamily: fonts.monoMedium,
    fontSize: 16,
  },
  area: {
    height: 'auto',
    minHeight: 120,
    paddingVertical: 14,
    lineHeight: 22,
    textAlignVertical: 'top',
  },
  error: { fontFamily: fonts.monoMedium, fontSize: 13 },
  hint: { fontFamily: fonts.mono, fontSize: 12, lineHeight: 17 },
})
