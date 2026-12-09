import { StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native'
import { colors, fonts } from './tokens'

type Props = TextInputProps & { label: string; error?: string | null }

/** Champ PJ-Champ : libellé en Plex Mono capitales, cadre noir 2 px, fond blanc, erreur en orange. */
export function Field({ label, error, style, ...input }: Props) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label.toUpperCase()}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.grisClair}
        style={[styles.input, error ? styles.inputError : null, style]}
        {...input}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.encre },
  input: {
    height: 52,
    borderWidth: 2,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
    paddingHorizontal: 16,
    fontFamily: fonts.monoMedium,
    fontSize: 16,
    color: colors.encre,
  },
  inputError: { borderColor: colors.alerte },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})
