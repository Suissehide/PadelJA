import { type ReactNode, useEffect, useRef, useState } from 'react'
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { IconButton, TextLink } from './Button'
import { ChevronDown, ChevronUp, X } from './Icon'
import { Tabs } from './Nav'
import { useUiTexts } from './texts'
import { useTheme } from './theme'
import { fonts, rules } from './tokens'

/**
 * Panneau latéral PJ-Panneau : s'ouvre par-dessus l'écran, à droite, sur un fond assombri (le menu reste visible).
 * Barre d'outils (précédent, suivant pour passer d'un élément à l'autre, actions, fermer), en-tête blanc, onglets, contenu qui défile.
 * À placer en dernier enfant d'une vue en `position: relative` qui occupe l'écran ; plein écran sur téléphone.
 * Se ferme au toucher du fond et avec Échap (web). Entre en glissant depuis la droite, fond en fondu,
 * et ressort de même avant de disparaître (pas d'animation si l'appareil demande de réduire les mouvements).
 */
export function SidePanel<K extends string>({
  open,
  onClose,
  label,
  head,
  actions,
  position,
  tabs,
  footer,
  children,
  width = 600,
}: {
  open: boolean
  onClose: () => void
  /** Nom du panneau pour les lecteurs d'écran (« Détail de la paire »). */
  label: string
  /** En-tête blanc sous la barre d'outils (numéro, nom, état). */
  head?: ReactNode
  /** À droite de la barre d'outils, avant ✕ (menu « Actions »). */
  actions?: ReactNode
  /** Rang de l'élément affiché et flèches pour passer au précédent ou au suivant. */
  position?: { index: number; total: number; onPrev: () => void; onNext: () => void }
  tabs?: { items: readonly { key: K; label: string }[]; active: K; onSelect: (key: K) => void }
  /** Pied fixe (bouton d'enregistrement). */
  footer?: ReactNode
  children: ReactNode
  width?: number
}) {
  const texts = useUiTexts()
  const c = useTheme()
  useEffect(() => {
    if (!open || Platform.OS !== 'web') return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  // Reste affiché le temps de l'animation de sortie
  const [shown, setShown] = useState(open)
  const progress = useRef(new Animated.Value(open ? 1 : 0)).current
  useEffect(() => {
    if (open) setShown(true)
    let cancelled = false
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (cancelled) return
        Animated.timing(progress, {
          toValue: open ? 1 : 0,
          duration: reduce ? 0 : open ? 240 : 180,
          easing: open ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
          useNativeDriver: Platform.OS !== 'web',
        }).start(({ finished }) => {
          if (finished && !open) setShown(false)
        })
      })
    return () => {
      cancelled = true
    }
  }, [open, progress])
  if (!open && !shown) return null
  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [width, 0] })
  return (
    <View style={styles.layer} pointerEvents={open ? 'auto' : 'none'}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, { opacity: progress }]}>
        <Pressable
          accessibilityLabel={texts.closePanel}
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <Animated.View
        role="complementary"
        aria-label={label}
        style={[
          styles.aside,
          { width, backgroundColor: c.papier, borderColor: c.encre },
          { transform: [{ translateX }] },
        ]}
      >
        <View style={[styles.top, { backgroundColor: c.blanc, borderColor: c.encre }]}>
          <View style={styles.toolbar}>
            <View style={styles.row}>
              {position ? (
                <>
                  <IconButton
                    icon={ChevronUp}
                    label={texts.previous}
                    onPress={position.onPrev}
                    disabled={position.index <= 0}
                  />
                  <IconButton
                    icon={ChevronDown}
                    label={texts.next}
                    onPress={position.onNext}
                    disabled={position.index >= position.total - 1}
                  />
                  <Text style={[styles.count, { color: c.grisTexte }]}>
                    {position.index + 1} / {position.total}
                  </Text>
                </>
              ) : null}
            </View>
            <View style={styles.row}>
              {actions}
              <IconButton icon={X} label={texts.close} variant="noir" onPress={onClose} />
            </View>
          </View>
          {head}
        </View>
        {tabs ? <Tabs {...tabs} /> : null}
        <ScrollView style={styles.grow} contentContainerStyle={styles.body}>
          {children}
        </ScrollView>
        {footer ? <View style={[styles.footer, { borderColor: c.encre }]}>{footer}</View> : null}
      </Animated.View>
    </View>
  )
}

/**
 * Case d'état avec son action (« ○ ABSENTE · Marquer présente », « À PAYER · Encaisser ») :
 * dans l'en-tête d'un panneau, deux ou trois côte à côte.
 */
export function StateTile({
  text,
  tone = 'encre',
  action,
  onAction,
}: {
  text: string
  tone?: 'encre' | 'piste' | 'alerte'
  action?: string
  onAction?: () => void
}) {
  const c = useTheme()
  return (
    <View style={[styles.tile, { borderColor: c.encre }]}>
      <Text style={[styles.tileText, { color: c[tone] }]} numberOfLines={2}>
        {text}
      </Text>
      {action && onAction ? <TextLink label={action} onPress={onAction} /> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 20 },
  scrim: { backgroundColor: 'rgba(17,17,17,0.4)' },
  aside: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    maxWidth: '100%',
    borderLeftWidth: rules.section,
  },
  top: { paddingHorizontal: 24, paddingVertical: 16, gap: 12, borderBottomWidth: rules.ligne },
  toolbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  count: { fontFamily: fonts.monoBold, fontSize: 12, marginLeft: 6 },
  grow: { flex: 1 },
  body: { paddingHorizontal: 24, paddingVertical: 20, gap: 14 },
  footer: { padding: 16, paddingHorizontal: 24, borderTopWidth: rules.ligne },
  tile: {
    flex: 1,
    minWidth: 180,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: rules.ligne,
  },
  tileText: { flexShrink: 1, fontFamily: fonts.monoBold, fontSize: 12, lineHeight: 17 },
})
