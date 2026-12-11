import { Banner } from '@padelja/design-system'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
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
    <Banner
      tone="alerte"
      text={`Support · connecté en tant que ${as.email} (journalisé)`}
      action="Quitter"
      onPress={async () => {
        await setImpersonation(null)
        router.replace('/plateforme')
      }}
    />
  )
}
