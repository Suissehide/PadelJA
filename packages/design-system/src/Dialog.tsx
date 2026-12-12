import type { ReactNode } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useTheme } from './theme'
import { fonts, rules } from './tokens'

/**
 * Popup PJ-Popup : fond assombri, panneau papier à angles droits, titre en Anton, actions en bas.
 * Se ferme au toucher du fond et avec la touche retour (Android) ou Échap (web).
 */
export function Dialog({
  open,
  title,
  onClose,
  children,
  actions,
}: {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  /** Boutons en pied de popup (Valider, Annuler…). */
  actions?: ReactNode
}) {
  const c = useTheme()
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable
          accessibilityLabel="Fermer"
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.5)' }]}
        />
        <View
          accessibilityViewIsModal
          style={[styles.panel, { backgroundColor: c.papier, borderColor: c.encre }]}
        >
          <View style={[styles.head, { borderColor: c.encre }]}>
            <Text style={[styles.title, { color: c.encre }]}>{title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Fermer" onPress={onClose}>
              <Text style={[styles.close, { color: c.encre }]}>×</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.body}>{children}</ScrollView>
          {actions ? <View style={styles.actions}>{actions}</View> : null}
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  panel: { width: '100%', maxWidth: 420, maxHeight: '90%', borderWidth: 2 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: rules.section,
  },
  title: { fontFamily: fonts.display, fontSize: 24, textTransform: 'uppercase' },
  close: { fontFamily: fonts.monoBold, fontSize: 28, lineHeight: 28, paddingHorizontal: 4 },
  body: { padding: 16, gap: 12 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, padding: 16, paddingTop: 0 },
})
