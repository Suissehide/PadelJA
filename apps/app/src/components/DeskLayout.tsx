import { colors } from '@padelja/design-system'
import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'

/** Gabarit de page bureau : le rail (composant Rail) à gauche, l'écran (children) occupe le reste. */
export function DeskLayout({ rail, children }: { rail: ReactNode; children: ReactNode }) {
  return (
    <View style={styles.shell}>
      {rail}
      <View style={styles.main}>{children}</View>
    </View>
  )
}

const styles = StyleSheet.create({
  shell: { flex: 1, flexDirection: 'row', backgroundColor: colors.papier },
  main: { flex: 1, minWidth: 0 },
})
