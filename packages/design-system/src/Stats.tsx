import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useTheme } from './theme'
import { fonts, rules } from './tokens'

/** Barre de remplissage : part de `value` sur `max`, encre sur blanc, cadre d'un filet. */
export function FillBar({ value, max, label }: { value: number; max: number; label?: string }) {
  const c = useTheme()
  const done = Math.max(0, Math.min(value, max))
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max, now: done }}
      style={[styles.bar, { borderColor: c.encre, backgroundColor: c.blanc }]}
    >
      <View style={{ flex: done, backgroundColor: c.encre }} />
      <View style={{ flex: max - done }} />
    </View>
  )
}

/**
 * Ligne de statistique : intitulé à gauche (lien si `onPress`), chiffre à droite, détail en
 * dessous et barre de remplissage facultative. Même ligne pour tournois, catégories et joueurs.
 */
export function StatRow({
  title,
  value,
  detail,
  bar,
  onPress,
}: {
  title: string
  value: string
  detail?: string
  bar?: { value: number; max: number }
  onPress?: () => void
}) {
  const c = useTheme()
  return (
    <View style={[styles.row, { borderColor: c.encre }]}>
      <View style={styles.head}>
        <Pressable
          disabled={!onPress}
          onPress={onPress}
          accessibilityRole={onPress ? 'link' : undefined}
          style={styles.grow}
        >
          <Text
            style={[styles.title, { color: c.encre }, onPress && styles.link]}
            numberOfLines={2}
          >
            {title}
          </Text>
        </Pressable>
        <Text style={[styles.value, { color: c.encre }]}>{value}</Text>
      </View>
      {bar ? <FillBar value={bar.value} max={bar.max} label={title} /> : null}
      {detail ? <Text style={[styles.detail, { color: c.grisTexte }]}>{detail}</Text> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', height: 8, borderWidth: 1 },
  row: { gap: 8, paddingVertical: 12, borderBottomWidth: rules.ligne },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: 16 },
  grow: { flex: 1, minWidth: 0 },
  title: { fontFamily: fonts.monoBold, fontSize: 14, lineHeight: 20 },
  link: { textDecorationLine: 'underline' },
  value: { fontFamily: fonts.monoMedium, fontSize: 14, fontVariant: ['tabular-nums'] },
  detail: { fontFamily: fonts.monoMedium, fontSize: 12, lineHeight: 18 },
})
