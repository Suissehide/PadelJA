import * as Updates from 'expo-updates'
import { useEffect } from 'react'
import { AppState, Platform } from 'react-native'

/**
 * Correctifs à chaud (PJA-111) : en plus du contrôle au lancement, l'app cherche une mise à jour quand elle
 * revient au premier plan et la recharge aussitôt (personne n'est en pleine saisie à ce moment-là).
 */
export function useHotUpdates() {
  useEffect(() => {
    if (__DEV__ || Platform.OS === 'web' || !Updates.isEnabled) return
    const sub = AppState.addEventListener('change', async (state) => {
      if (state !== 'active') return
      try {
        const { isAvailable } = await Updates.checkForUpdateAsync()
        if (!isAvailable) return
        await Updates.fetchUpdateAsync()
        await Updates.reloadAsync()
      } catch {
        // Réseau absent : on réessaiera au prochain retour au premier plan
      }
    })
    return () => sub.remove()
  }, [])
}
