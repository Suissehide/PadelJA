import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  AccessibilityInfo,
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useUiTexts } from './texts'
import { useTheme } from './theme'
import { fonts } from './tokens'

export type ToastTone = 'succes' | 'erreur' | 'info'

type Item = { id: number; tone: ToastTone; text: string }

export type ToastApi = {
  show: (text: string, tone?: ToastTone) => void
  success: (text: string) => void
  error: (text: string) => void
  info: (text: string) => void
}

const noop = () => {}
const ToastContext = createContext<ToastApi>({ show: noop, success: noop, error: noop, info: noop })

/** Durée d'affichage : une erreur reste plus longtemps, le temps de la lire. */
const DURATION: Record<ToastTone, number> = { succes: 3500, info: 4500, erreur: 7000 }
const MAX = 3

/** Pile de toasts en bas de l'écran. À placer une fois, autour de l'app. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Item[]>([])
  const next = useRef(1)

  const dismiss = useCallback((id: number) => setItems((l) => l.filter((i) => i.id !== id)), [])

  const show = useCallback((text: string, tone: ToastTone = 'succes') => {
    if (!text) return
    const id = next.current++
    // Même message déjà affiché : on le remplace (minuterie relancée) au lieu de l'empiler
    setItems((l) => [...l.filter((i) => i.text !== text).slice(-(MAX - 1)), { id, tone, text }])
    if (Platform.OS !== 'web') AccessibilityInfo.announceForAccessibility(text)
  }, [])

  const api = useMemo<ToastApi>(
    () => ({
      show,
      success: (t) => show(t, 'succes'),
      error: (t) => show(t, 'erreur'),
      info: (t) => show(t, 'info'),
    }),
    [show],
  )

  return (
    <ToastContext.Provider value={api}>
      <View style={styles.root}>
        {children}
        <View pointerEvents="box-none" style={styles.stack}>
          {items.map((i) => (
            <AnimatedToast key={i.id} item={i} onDone={dismiss} />
          ))}
        </View>
      </View>
    </ToastContext.Provider>
  )
}

/** Affiche un toast : `toast.success('Profil enregistré')`, `toast.error(message)`. */
export const useToast = () => useContext(ToastContext)

/**
 * Comme useState pour un message, mais chaque message posé s'affiche en toast.
 * La valeur reste lisible pour la logique de l'écran ; elle n'a plus à être affichée en ligne.
 */
export function useToastState(tone: ToastTone) {
  const toast = useToast()
  const [value, setValue] = useState<string | null>(null)
  const set = useCallback(
    (v: string | null) => {
      setValue(v)
      if (v) toast.show(v, tone)
    },
    [tone],
  )
  return [value, set] as const
}
/** Erreur d'action affichée en toast orange. */
export const useToastError = () => useToastState('erreur')
/** Confirmation (« Profil enregistré ») affichée en toast. */
export const useToastSuccess = () => useToastState('succes')

function AnimatedToast({ item, onDone }: { item: Item; onDone: (id: number) => void }) {
  const anim = useRef(new Animated.Value(0)).current
  const native = Platform.OS !== 'web'

  const close = useCallback(() => {
    Animated.timing(anim, { toValue: 0, duration: 160, useNativeDriver: native }).start(() =>
      onDone(item.id),
    )
  }, [anim, item.id, native, onDone])

  useEffect(() => {
    Animated.timing(anim, { toValue: 1, duration: 180, useNativeDriver: native }).start()
    const timer = setTimeout(close, DURATION[item.tone])
    return () => clearTimeout(timer)
  }, [anim, close, item.tone, native])

  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [16, 0] })
  return (
    <Animated.View style={{ opacity: anim, transform: [{ translateY }] }}>
      <Toast tone={item.tone} text={item.text} onPress={close} />
    </Animated.View>
  )
}

/** Toast seul : encre pour une confirmation, bleu piste pour une info, orange alerte pour une erreur. */
export function Toast({
  tone = 'succes',
  text,
  onPress,
}: {
  tone?: ToastTone
  text: string
  onPress?: () => void
}) {
  const texts = useUiTexts()
  const c = useTheme()
  const bg = tone === 'erreur' ? c.alerte : tone === 'info' ? c.piste : c.encre
  const fg = tone === 'succes' ? c.papier : '#FFFFFF'
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={tone === 'erreur' ? 'alert' : 'text'}
      accessibilityLiveRegion={tone === 'erreur' ? 'assertive' : 'polite'}
      accessibilityHint={onPress ? texts.tapToClose : undefined}
      style={[styles.toast, { backgroundColor: bg }]}
    >
      <Text style={[styles.kicker, { color: fg }]}>
        {tone === 'succes' ? 'OK' : tone === 'info' ? texts.info : texts.error}
      </Text>
      <Text style={[styles.text, { color: fg }]}>{text}</Text>
      {onPress ? <Text style={[styles.close, { color: fg }]}>×</Text> : null}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  stack: {
    position: Platform.OS === 'web' ? ('fixed' as 'absolute') : 'absolute',
    left: 16,
    right: 16,
    bottom: 32,
    alignItems: 'center',
    gap: 8,
    zIndex: 1000,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
    paddingVertical: 12,
    paddingHorizontal: 16,
    maxWidth: 480,
    width: '100%',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7 },
  text: { flex: 1, fontFamily: fonts.monoMedium, fontSize: 14, lineHeight: 19 },
  close: { fontFamily: fonts.monoBold, fontSize: 18, lineHeight: 19 },
})
