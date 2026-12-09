import Constants from 'expo-constants'
import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'
import { api } from '@/lib/api'
import { storage } from '@/lib/storage'

// App au premier plan : la notification s'affiche quand même (le joueur attend son appel)
if (Platform.OS !== 'web')
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  })

const key = (convocationId: string) => `padelja_push_${convocationId}`

/** Appareil abonné à cette paire ? (jeton gardé pour le désabonnement) */
export const subscribedToken = (convocationId: string) => storage.get(key(convocationId))

/** Push natif (PJA-61) : autorisation demandée ici, au moment où le joueur veut être prévenu. */
export async function subscribePush(convocationId: string): Promise<string | null> {
  if (Platform.OS === 'web')
    return 'Installe l’app Padel JA pour être prévenu de l’appel de ton match.'
  const { status } = await Notifications.requestPermissionsAsync()
  if (status !== 'granted')
    return 'Notifications refusées : autorise-les dans les réglages du téléphone.'
  if (Platform.OS === 'android')
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Appels de match',
      importance: Notifications.AndroidImportance.HIGH,
    })
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined
  if (!projectId) return 'Notifications pas encore configurées sur cette version de l’app.'
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId })
  const { error } = await api.POST('/public/convocations/{id}/push', {
    params: { path: { id: convocationId } },
    body: { token, platform: Platform.OS === 'ios' ? 'ios' : 'android' },
  })
  if (error) return 'Abonnement impossible pour le moment, réessaie.'
  await storage.set(key(convocationId), token)
  return null
}

export async function unsubscribePush(convocationId: string) {
  const token = await subscribedToken(convocationId)
  if (!token) return
  await api.POST('/public/convocations/{id}/push/unsubscribe', {
    params: { path: { id: convocationId } },
    body: { token, platform: Platform.OS === 'ios' ? 'ios' : 'android' },
  })
  await storage.remove(key(convocationId))
}
