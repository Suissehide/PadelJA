import { colors, fonts } from '@padelja/design-system'
import { useEffect, useState } from 'react'
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native'
import { dismissConflicts, flush, type OfflineState, subscribe } from '@/lib/offline'

/** Bandeau « hors ligne / N actions en attente » et saisies refusées à la synchro (montrées au JAP). */
export function OfflineBanner() {
  const [s, setS] = useState<OfflineState>({ online: true, pending: 0, conflicts: [] })
  useEffect(() => {
    const off = subscribe(setS)
    // Réveil de l'appareil et nouvel essai régulier tant que la file n'est pas vide
    const sub = AppState.addEventListener('change', (st) => st === 'active' && flush())
    const timer = setInterval(flush, 10_000)
    flush()
    return () => {
      off()
      sub.remove()
      clearInterval(timer)
    }
  }, [])
  if (s.online && !s.pending && !s.conflicts.length) return null
  return (
    <View style={[styles.bar, s.conflicts.length ? styles.alert : null]}>
      {!s.online || s.pending ? (
        <Text style={styles.text}>
          {s.online ? 'Synchronisation' : 'Hors ligne'} · {s.pending} action
          {s.pending > 1 ? 's' : ''} en attente
        </Text>
      ) : null}
      {s.conflicts.map((c, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: liste figée jusqu'à la fermeture
        <Text key={i} style={styles.text}>
          {c.label} non appliqué : {c.message}
        </Text>
      ))}
      {s.conflicts.length ? (
        <Pressable onPress={dismissConflicts} accessibilityRole="button">
          <Text style={styles.link}>Vu, recharger l'écran pour voir l'état actuel</Text>
        </Pressable>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  bar: { backgroundColor: colors.encre, paddingHorizontal: 16, paddingVertical: 10, gap: 4 },
  alert: { backgroundColor: colors.alerte },
  text: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.papier },
  link: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    color: colors.papier,
    textDecorationLine: 'underline',
  },
})
