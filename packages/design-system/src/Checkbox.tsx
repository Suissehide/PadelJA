import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Check, Icon } from './Icon'
import { useTheme } from './theme'
import { fonts, touch } from './tokens'

type Props = {
  checked: boolean
  onChange: (checked: boolean) => void
  /** Libellé principal (Label) ; ou des enfants pour un texte libre. */
  label?: string
  /** Précision grise sous le libellé. */
  detail?: string
  children?: ReactNode
}

/** Case à cocher : carré de 24 px, plein quand cochée, toute la ligne est cliquable. */
export function Checkbox({ checked, onChange, label, detail, children }: Props) {
  const c = useTheme()
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      onPress={() => onChange(!checked)}
      style={styles.row}
    >
      <View style={[styles.box, { borderColor: c.encre }, checked && { backgroundColor: c.encre }]}>
        {checked ? <Icon icon={Check} size={16} color={c.papier} strokeWidth={3} /> : null}
      </View>
      <View style={styles.text}>
        {label ? <Text style={[styles.label, { color: c.encre }]}>{label}</Text> : null}
        {detail ? <Text style={[styles.detail, { color: c.grisTexte }]}>{detail}</Text> : null}
        {children}
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: touch },
  box: { width: 24, height: 24, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  tick: { fontFamily: fonts.monoBold, fontSize: 14, lineHeight: 16 },
  text: { flex: 1, gap: 2 },
  label: { fontFamily: fonts.monoMedium, fontSize: 14 },
  detail: { fontFamily: fonts.mono, fontSize: 13 },
})
