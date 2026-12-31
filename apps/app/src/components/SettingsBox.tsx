import { colors, rules } from '@padelja/design-system'
import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'

/** Encadré blanc d'une série d'interrupteurs qui s'appliquent tout de suite. */
export const SettingsBox = ({ children }: { children: ReactNode }) => (
  <View style={styles.box}>{children}</View>
)

const styles = StyleSheet.create({
  box: {
    gap: 4,
    padding: 12,
    borderWidth: rules.ligne,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
  },
})
