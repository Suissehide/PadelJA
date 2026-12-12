import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useTheme } from './theme'
import { fonts } from './tokens'

type Props<T extends string> = {
  options: readonly { value: T; label: string }[]
  value: T | null
  onChange: (value: T) => void
  /** Cases étirées sur toute la largeur (formulaires mobiles). Par défaut : cases à leur taille (A B C D). */
  fill?: boolean
  /** « petit » : cases de 40 px en Plex Mono, pour un réglage secondaire dans un formulaire. */
  size?: 'normal' | 'petit'
}

/** Choix exclusif (onglets PJ-Onglets) : cases cadrées 2 px, la case choisie passe à l'encre. */
export function Choices<T extends string>({
  options,
  value,
  onChange,
  fill,
  size = 'normal',
}: Props<T>) {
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
            style={(state) => {
              const { hovered } = state as typeof state & { hovered?: boolean }
              return [
                styles.choice,
                fill && styles.fill,
                size === 'petit' && styles.choiceSmall,
                { borderColor: c.encre },
                hovered && !on && { backgroundColor: c.blanc },
                on && { backgroundColor: c.encre },
              ]
            }}
          >
            <Text
              style={[
                styles.text,
                size === 'petit' && styles.textSmall,
                { color: on ? c.papier : c.encre },
              ]}
              numberOfLines={1}
            >
              {o.label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 4, flexWrap: 'wrap' },
  fill: { flexGrow: 1 },
  choice: {
    minWidth: 52,
    minHeight: 52,
    paddingHorizontal: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { fontFamily: fonts.display, fontSize: 24, textTransform: 'uppercase' },
  choiceSmall: { minHeight: 40, paddingHorizontal: 12, borderWidth: 1.5 },
  textSmall: { fontFamily: fonts.monoBold, fontSize: 13, textTransform: 'none' },
})
