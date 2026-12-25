import { colors, Icon, MenuIcon, X } from '@padelja/design-system'
import { usePathname } from 'expo-router'
import { useEffect, useState } from 'react'
import { Modal, Pressable, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ClubMenu } from '@/components/ClubMenu'
import { tr } from '@/lib/i18n'

/**
 * Téléphone : menu du club en tiroir à gauche (maquette App M13), le même que sur ordinateur
 * (tournoi en cours, Nouveau tournoi, rubriques Tournois, Club, Compte). Se ferme en changeant de
 * page ou au toucher du fond.
 */
export function ClubDrawerButton({ route }: { route: string }) {
  const [open, setOpen] = useState(false)
  const pathname = usePathname()
  // biome-ignore lint/correctness/useExhaustiveDependencies: fermé à chaque changement de page
  useEffect(() => setOpen(false), [pathname])
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={tr('clubDrawer.ouvrirMenuClub')}
        onPress={() => setOpen(true)}
        style={styles.burger}
      >
        <Icon icon={MenuIcon} size={20} color={colors.blanc} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.root}>
          <SafeAreaView style={styles.drawer} edges={['top', 'bottom', 'left']}>
            <ClubMenu route={route} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={tr('ui.closeMenu')}
              onPress={() => setOpen(false)}
              style={styles.close}
            >
              <Icon icon={X} size={18} color={colors.blanc} />
            </Pressable>
          </SafeAreaView>
          <Pressable
            accessibilityLabel={tr('ui.closeMenu')}
            style={styles.backdrop}
            onPress={() => setOpen(false)}
          />
        </View>
      </Modal>
    </>
  )
}

const styles = StyleSheet.create({
  burger: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.encre,
  },
  root: { flex: 1, flexDirection: 'row' },
  drawer: {
    width: 300,
    maxWidth: '85%',
    backgroundColor: colors.menu,
    borderRightWidth: 6,
    borderColor: colors.encre,
  },
  close: { position: 'absolute', top: 14, right: 14, padding: 6 },
  backdrop: { flex: 1, backgroundColor: 'rgba(17,17,17,0.45)' },
})
