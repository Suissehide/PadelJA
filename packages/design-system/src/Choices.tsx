import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useTheme } from './theme'
import { fonts, touch } from './tokens'

type Props<T extends string> = {
  options: readonly { value: T; label: string }[]
  value: T | null
  onChange: (value: T) => void
}

/** Choix exclusif (onglets PJ-Onglets) : cases cadrées 2 px, la case choisie passe à l'encre. */
export function Choices<T extends string>({ options, value, onChange }: Props<T>) {
  const c = useTheme()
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
            style={[styles.choice, { borderColor: c.encre }, on && { backgroundColor: c.encre }]}
          >
            <Text style={[styles.text, { color: on ? c.papier : c.encre }]} numberOfLines={1}>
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
    minHeight: touch,
    paddingHorizontal: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { fontFamily: fonts.display, fontSize: 20 },
})
