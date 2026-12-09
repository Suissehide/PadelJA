import { colors, fonts } from '@padelja/design-system'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { type Impersonation, onImpersonation, setImpersonation } from '@/lib/impersonation'

/** Bandeau visible sur tous les écrans pendant une session de support « en tant que » (PJA-78). */
export function ImpersonationBanner() {
  const [as, setAs] = useState<Impersonation | null>(null)
  useEffect(() => {
    const off = onImpersonation(setAs)
    return () => {
      off()
    }
  }, [])
  if (!as) return null
  return (
    <View style={styles.bar}>
      <Text style={styles.text}>SUPPORT · connecté en tant que {as.email} (journalisé)</Text>
      <Pressable
        accessibilityRole="button"
        onPress={async () => {
          await setImpersonation(null)
          router.replace('/plateforme')
        }}
      >
        <Text style={styles.link}>Quitter</Text>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.alerte,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  text: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.papier, flexShrink: 1 },
  link: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    color: colors.papier,
    textDecorationLine: 'underline',
  },
})
