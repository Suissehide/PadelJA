import { Banner } from '@padelja/design-system'
import { useEffect, useState } from 'react'
import { AppState, View } from 'react-native'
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
    <View>
      {!s.online || s.pending ? (
        <Banner
          tone={s.online ? 'encre' : 'alerte'}
          text={`${s.online ? 'Synchronisation' : 'Hors ligne'} · ${s.pending} action${s.pending > 1 ? 's' : ''} en attente`}
          action="Synchro auto"
        />
      ) : null}
      {s.conflicts.map((c, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: liste figée jusqu'à la fermeture
        <Banner key={i} tone="alerte" text={`${c.label} non appliqué : ${c.message}`} />
      ))}
      {s.conflicts.length ? (
        <Banner
          tone="alerte"
          text="Vu, recharger l'écran pour voir l'état actuel"
          action="OK"
          onPress={dismissConflicts}
        />
      ) : null}
    </View>
  )
}
