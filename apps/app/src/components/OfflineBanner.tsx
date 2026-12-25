import { Banner } from '@padelja/design-system'
import { useEffect, useState } from 'react'
import { AppState, View } from 'react-native'
import { tr } from '@/lib/i18n'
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
          text={tr.n('offlineBanner.actionAttente', s.pending, {
            line: s.online ? tr('offlineBanner.synchronisation') : tr('offlineBanner.horsLigne'),
          })}
          action={tr('offlineBanner.synchroAuto')}
        />
      ) : null}
      {s.conflicts.map((c, i) => (
        <Banner
          // biome-ignore lint/suspicious/noArrayIndexKey: liste figée jusqu'à la fermeture
          key={i}
          tone="alerte"
          text={tr('offlineBanner.nonApplique', { label: tr.label(c.label), message: c.message })}
        />
      ))}
      {s.conflicts.length ? (
        <Banner
          tone="alerte"
          text={tr('offlineBanner.vuRechargerEcranPour')}
          action={tr('offlineBanner.ok')}
          onPress={dismissConflicts}
        />
      ) : null}
    </View>
  )
}
