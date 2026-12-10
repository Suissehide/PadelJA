'use client'

import { useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Animated, Easing, type ViewStyle } from 'react-native'

/** Respecte « réduire les animations » du système (web : prefers-reduced-motion). */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduced)
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced)
    return () => sub.remove()
  }, [])
  return reduced
}

const loop = (steps: Animated.CompositeAnimation[]) => Animated.loop(Animated.sequence(steps))

const to = (v: Animated.Value, value: number, duration: number, delay = 0) =>
  Animated.timing(v, {
    toValue: value,
    duration,
    delay,
    easing: Easing.inOut(Easing.quad),
    useNativeDriver: false,
  })

/** Montée à l'ouverture de la page (le seul mouvement d'entrée du site). */
export function Rise({
  children,
  delay = 0,
  style,
}: {
  children: React.ReactNode
  delay?: number
  style?: ViewStyle
}) {
  const reduced = useReducedMotion()
  const v = useRef(new Animated.Value(0)).current
  useEffect(() => {
    if (reduced) return v.setValue(1)
    Animated.timing(v, {
      toValue: 1,
      duration: 700,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start()
  }, [reduced, delay, v])
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: v,
          transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  )
}

/** Flottement lent du téléphone. */
export function Float({ children }: { children: React.ReactNode }) {
  const reduced = useReducedMotion()
  const v = useRef(new Animated.Value(0)).current
  useEffect(() => {
    if (reduced) return
    const a = loop([to(v, 1, 3000), to(v, 0, 3000)])
    a.start()
    return () => a.stop()
  }, [reduced, v])
  return (
    <Animated.View
      style={{
        transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -12] }) }],
      }}
    >
      {children}
    </Animated.View>
  )
}

/** Point « en direct » qui bat. */
export function Pulse({ color, size = 10 }: { color: string; size?: number }) {
  const reduced = useReducedMotion()
  const v = useRef(new Animated.Value(1)).current
  useEffect(() => {
    if (reduced) return
    const a = loop([to(v, 0.25, 700), to(v, 1, 700)])
    a.start()
    return () => a.stop()
  }, [reduced, v])
  return (
    <Animated.View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        opacity: v,
      }}
    />
  )
}

/**
 * Notification qui tombe sur le téléphone puis repart, toutes les 7 s :
 * le moment clé du produit, l'appel du match.
 */
export function Notif({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const reduced = useReducedMotion()
  const v = useRef(new Animated.Value(0)).current
  useEffect(() => {
    if (reduced) return v.setValue(1)
    const a = loop([
      to(v, 0, 0, 1200),
      to(v, 1, 450),
      to(v, 1, 0, 3600),
      to(v, 0, 450),
      to(v, 0, 0, 1300),
    ])
    a.start()
    return () => a.stop()
  }, [reduced, v])
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        style,
        {
          opacity: v,
          transform: [
            { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) },
            { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  )
}
