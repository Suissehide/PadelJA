import { StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native'
import { useTheme } from './theme'
import { fonts } from './tokens'

type Props = TextInputProps & { label: string; error?: string | null }

/** Champ PJ-Champ : libellé en Plex Mono capitales, cadre noir 2 px, fond blanc, erreur en orange. */
export function Field({ label, error, style, ...input }: Props) {
  const c = useTheme()
  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { color: c.encre }]}>{label.toUpperCase()}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.grisClair}
        style={[
          styles.input,
          { borderColor: error ? c.alerte : c.encre, backgroundColor: c.blanc, color: c.encre },
          style,
        ]}
        {...input}
      />
      {error ? <Text style={[styles.error, { color: c.alerte }]}>{error}</Text> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7 },
  input: {
    height: 52,
    borderWidth: 2,
    paddingHorizontal: 16,
    fontFamily: fonts.monoMedium,
    fontSize: 16,
  },
  error: { fontFamily: fonts.monoMedium, fontSize: 13 },
})
