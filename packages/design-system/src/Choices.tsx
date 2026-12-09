import { Pressable, StyleSheet, Text, View } from 'react-native'
import { colors, fonts } from './tokens'

type Props<T extends string> = {
  options: readonly { value: T; label: string }[]
  value: T | null
  onChange: (value: T) => void
}

/** Choix exclusif (onglets PJ-Onglets) : cases cadrées 2 px, la case choisie passe à l'encre. */
export function Choices<T extends string>({ options, value, onChange }: Props<T>) {
  return (
    <View style={styles.row} accessibilityRole="radiogroup">
      {options.map((o) => {
        const on = o.value === value
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[styles.choice, on && styles.on]}
          >
            <Text style={[styles.text, on && styles.textOn]} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  choice: {
    flexGrow: 1,
    minHeight: 48,
    paddingHorizontal: 12,
    borderWidth: 2,
    borderColor: colors.encre,
    alignItems: 'center',
    justifyContent: 'center',
  },
  on: { backgroundColor: colors.encre },
  text: { fontFamily: fonts.display, fontSize: 20, color: colors.encre },
  textOn: { color: colors.blanc },
})
