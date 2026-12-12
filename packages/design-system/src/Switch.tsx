import { type ReactNode, useEffect, useRef, useState } from 'react'
import {
  AccessibilityInfo,
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useTheme } from './theme'
import { fonts, touch } from './tokens'

type Props = {
  value: boolean
  onChange: (value: boolean) => void
  /** Libellé principal ; ou des enfants pour un texte libre. */
  label?: string
  /** Précision grise sous le libellé. */
  detail?: string
  /** Nom lu par les lecteurs d'écran quand le libellé visible ne suffit pas. */
  accessibilityLabel?: string
  disabled?: boolean
  children?: ReactNode
}

const TRACK_W = 44
const TRACK_H = 24
const BORDER = 2
const KNOB = 14
/** Course du carré : de l'intérieur gauche à l'intérieur droit, 3 px de marge de chaque côté. */
const TRAVEL = TRACK_W - BORDER * 2 - KNOB - 6

/**
 * Interrupteur : pour un réglage qui prend effet tout de suite (pas de bouton Enregistrer).
 * Rail rectangulaire de 44 × 24, carré qui glisse ; plein d'encre quand c'est activé, comme la case cochée.
 * Toute la ligne est cliquable ; dans un formulaire validé par un bouton, préférer Checkbox.
 */
export function Switch({
  value,
  onChange,
  label,
  detail,
  accessibilityLabel,
  disabled,
  children,
}: Props) {
  const c = useTheme()
  const x = useRef(new Animated.Value(value ? 1 : 0)).current
  const [reduce, setReduce] = useState(false)

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduce)
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce)
    return () => sub.remove()
  }, [])

  useEffect(() => {
    if (reduce) return x.setValue(value ? 1 : 0)
    Animated.timing(x, {
      toValue: value ? 1 : 0,
      duration: 140,
      useNativeDriver: Platform.OS !== 'web',
    }).start()
  }, [value, reduce, x])

  const translateX = x.interpolate({ inputRange: [0, 1], outputRange: [0, TRAVEL] })
  const hasText = Boolean(label || detail || children)

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      accessibilityLabel={accessibilityLabel ?? label}
      disabled={disabled}
      onPress={() => onChange(!value)}
      style={({ pressed }) => [
        styles.row,
        !hasText && styles.alone,
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      <View
        style={[
          styles.track,
          { borderColor: c.encre, backgroundColor: value ? c.encre : 'transparent' },
        ]}
      >
        <Animated.View
          style={[
            styles.knob,
            { backgroundColor: value ? c.papier : c.encre, transform: [{ translateX }] },
          ]}
        />
      </View>
      {hasText ? (
        <View style={styles.text}>
          {label ? <Text style={[styles.label, { color: c.encre }]}>{label}</Text> : null}
          {detail ? <Text style={[styles.detail, { color: c.grisTexte }]}>{detail}</Text> : null}
          {children}
        </View>
      ) : null}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: touch },
  alone: { minWidth: touch, justifyContent: 'center' },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.7 },
  track: {
    width: TRACK_W,
    height: TRACK_H,
    borderWidth: BORDER,
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  knob: { width: KNOB, height: KNOB },
  text: { flexShrink: 1, gap: 2 },
  label: { fontFamily: fonts.monoMedium, fontSize: 14 },
  detail: { fontFamily: fonts.mono, fontSize: 13 },
})
