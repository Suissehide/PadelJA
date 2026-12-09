import { colors, fonts } from '@padelja/design-system'
import { LOCALE_NAMES, LOCALES } from '@padelja/shared'
import { StyleSheet, Text, View } from 'react-native'
import { setLocale, useT } from '@/lib/i18n'

/** Choix de la langue (PJA-101), en pied des pages publiques. */
export function LanguagePicker() {
  const t = useT()
  return (
    <View style={styles.row} accessibilityLabel={t('common.language')}>
      {LOCALES.map((l) => (
        <Text
          key={l}
          accessibilityRole="button"
          accessibilityState={{ selected: l === t.locale }}
          onPress={() => setLocale(l)}
          style={[styles.item, l === t.locale && styles.on]}
        >
          {LOCALE_NAMES[l]}
        </Text>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 14, marginTop: 8 },
  item: { fontFamily: fonts.monoMedium, fontSize: 12, color: colors.grisTexte },
  on: { fontFamily: fonts.monoBold, color: colors.encre, textDecorationLine: 'underline' },
})
