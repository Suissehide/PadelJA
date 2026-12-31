import type { ReactNode } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Button } from './Button'
import { Icon, X } from './Icon'
import { useUiTexts } from './texts'
import { useTheme } from './theme'
import { fonts, rules } from './tokens'

/**
 * Popup PJ-Popup : fond assombri, panneau papier à angles droits et ombre pleine, titre en Anton, actions en bas.
 * Se ferme au toucher du fond et avec la touche retour (Android) ou Échap (web).
 */
export function Dialog({
  open,
  title,
  onClose,
  children,
  actions,
  footnote,
  width = 420,
}: {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  /** Boutons en pied de popup (Valider, Annuler…). */
  actions?: ReactNode
  /** Rappel à gauche des boutons (« 7 places libres · poids estimé 3 770 »). */
  footnote?: string
  /** Largeur maximale : 420 pour un réglage, 520 pour une confirmation, 760 pour un formulaire. */
  width?: number
}) {
  const texts = useUiTexts()
  const c = useTheme()
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable
          accessibilityLabel={texts.close}
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(17,17,17,0.55)' }]}
        />
        <View
          accessibilityViewIsModal
          accessibilityLabel={title}
          role="dialog"
          style={[
            styles.panel,
            {
              maxWidth: width,
              backgroundColor: c.papier,
              borderColor: c.encre,
              shadowColor: c.encre,
            },
          ]}
        >
          <View style={[styles.head, { borderColor: c.encre }]}>
            <Text style={[styles.title, { color: c.encre }]}>{title}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={texts.close}
              onPress={onClose}
              style={[styles.close, { backgroundColor: c.encre }]}
            >
              <Icon icon={X} size={18} color={c.papier} strokeWidth={2.5} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.body}>{children}</ScrollView>
          {actions || footnote ? (
            <View style={[styles.actions, { borderColor: c.encre }]}>
              {footnote ? (
                <Text style={[styles.footnote, { color: c.grisTexte }]}>{footnote}</Text>
              ) : (
                <View style={styles.grow} />
              )}
              {actions}
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  )
}

/**
 * Confirmation avant une action qu'on ne peut pas défaire (désister, déclarer forfait, rembourser) :
 * conséquence dite en clair, bouton orange qui nomme l'action. Les champs utiles (motif) vont en enfants.
 */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onClose,
  children,
  danger = true,
  disabled,
}: {
  open: boolean
  title: string
  message?: ReactNode
  confirmLabel: string
  /** Bouton de retour, « Annuler » par défaut ; à changer quand l'action confirmée est une annulation. */
  cancelLabel?: string
  onConfirm: () => void
  onClose: () => void
  children?: ReactNode
  /** Action destructrice : bouton orange (par défaut). Sinon bouton noir. */
  danger?: boolean
  disabled?: boolean
}) {
  const texts = useUiTexts()
  const c = useTheme()
  return (
    <Dialog
      open={open}
      title={title}
      onClose={onClose}
      width={520}
      actions={
        <>
          <Button label={cancelLabel ?? texts.cancel} variant="contour" onPress={onClose} />
          <Button
            label={confirmLabel}
            variant={danger ? 'alerte' : 'noir'}
            onPress={onConfirm}
            disabled={disabled}
          />
        </>
      }
    >
      {typeof message === 'string' ? (
        <Text style={[styles.message, { color: c.encre }]}>{message}</Text>
      ) : (
        message
      )}
      {children}
    </Dialog>
  )
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  panel: {
    width: '100%',
    maxHeight: '90%',
    borderWidth: 3,
    shadowOffset: { width: 12, height: 12 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 12,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderBottomWidth: rules.section,
  },
  title: {
    flex: 1,
    fontFamily: fonts.display,
    fontSize: 28,
    lineHeight: 32,
    textTransform: 'uppercase',
  },
  close: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontFamily: fonts.monoBold, fontSize: 15 },
  body: { padding: 24, gap: 14 },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderTopWidth: rules.ligne,
  },
  footnote: { flex: 1, fontFamily: fonts.monoBold, fontSize: 12 },
  grow: { flex: 1 },
  message: { fontFamily: fonts.monoMedium, fontSize: 14, lineHeight: 20 },
})
