import type { PushSubscriptionInput } from '@padelja/shared'
import Constants from 'expo-constants'
import * as Notifications from 'expo-notifications'
import { type Href, router } from 'expo-router'
import { useEffect } from 'react'
import { Platform } from 'react-native'
import { api } from '@/lib/api'
import { authClient, beforeEndSession } from '@/lib/auth'
import { tr, useLocale } from '@/lib/i18n'
import { ios, standalone } from '@/lib/install'
import { storage } from '@/lib/storage'

/**
 * Notifications (PJA-61, PJA-141) : app native par Expo, navigateur et app web installée par Web Push
 * (public/sw.js). L'appareil est lié au compte joueur, ou à une seule paire depuis sa convocation.
 */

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

/** Jeton de cet appareil quand il est lié au compte. */
const ACCOUNT = 'padelja_push_account'
/** Paires suivies sans compte : { convocation: jeton }. */
const PAIRS = 'padelja_push_pairs'

const pairs = async () => JSON.parse((await storage.get(PAIRS)) ?? '{}') as Record<string, string>

// ---------- Abonnement de l'appareil ----------

/** IOS : Safari ne donne les notifications qu'à l'app ajoutée à l'écran d'accueil. */
export function pushSupport(): 'OK' | 'IOS' | 'NONE' {
  if (Platform.OS !== 'web') return 'OK'
  if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)
    return 'OK'
  return ios() && !standalone() ? 'IOS' : 'NONE'
}

const bytes = (base64url: string) =>
  Uint8Array.from(atob(base64url.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const same = (a: ArrayBuffer | null | undefined, b: Uint8Array) =>
  !!a && a.byteLength === b.length && new Uint8Array(a).every((x, i) => x === b[i])

/** Abonnement du navigateur, déjà autorisé ; refait si les clés du serveur ont changé. */
async function webSubscription(): Promise<PushSubscriptionInput | string> {
  const { data } = await api.GET('/public/push-key')
  if (!data) return tr('push.failed')
  if (!data.key) return tr('push.notConfigured')
  const key = bytes(data.key)
  await navigator.serviceWorker.register('/sw.js')
  const { pushManager } = await navigator.serviceWorker.ready
  let sub = await pushManager.getSubscription()
  if (sub && !same(sub.options.applicationServerKey, key)) {
    await sub.unsubscribe()
    sub = null
  }
  sub ??= await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  const { p256dh = '', auth = '' } = sub.toJSON().keys ?? {}
  return { token: sub.endpoint, platform: 'web', keys: { p256dh, auth } }
}

async function nativeSubscription(): Promise<PushSubscriptionInput | string> {
  if (Platform.OS === 'android')
    await Notifications.setNotificationChannelAsync('default', {
      name: tr('push.channel'),
      importance: Notifications.AndroidImportance.HIGH,
    })
  // Boutons des convocations ; la réponse part de l'app, qui s'ouvre sur « ma paire »
  await Notifications.setNotificationCategoryAsync('convocation', [
    { identifier: 'CONFIRMED', buttonTitle: tr('pair.confirm') },
    { identifier: 'DECLINED', buttonTitle: tr('pair.decline') },
  ])
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined
  if (!projectId) return tr('push.notConfigured')
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId })
  return { token, platform: Platform.OS === 'ios' ? 'ios' : 'android' }
}

/**
 * Abonnement de cet appareil, ou l'explication à montrer. L'autorisation est demandée ici, au moment
 * où le joueur veut être prévenu (et en premier : Safari exige qu'elle suive directement le geste).
 */
async function askDevice(): Promise<PushSubscriptionInput | string> {
  try {
    if (Platform.OS !== 'web') {
      const { status } = await Notifications.requestPermissionsAsync()
      return status === 'granted' ? await nativeSubscription() : tr('push.denied')
    }
    const support = pushSupport()
    if (support !== 'OK') return tr(support === 'IOS' ? 'notif.iosHint' : 'notif.unsupported')
    if ((await Notification.requestPermission()) !== 'granted') return tr('notif.blocked')
    return await webSubscription()
  } catch {
    // Service push du navigateur injoignable (réseau filtré, navigation privée…)
    return tr('push.failed')
  }
}

const allowed = async () =>
  Platform.OS === 'web'
    ? pushSupport() === 'OK' && Notification.permission === 'granted'
    : (await Notifications.getPermissionsAsync()).status === 'granted'

// ---------- Compte joueur ----------

/** Cet appareil reçoit-il les notifications du compte ? */
export const accountPushOn = async () => !!(await storage.get(ACCOUNT)) && (await allowed())

/** Lie cet appareil au compte ; rend l'explication à montrer en cas d'échec, sinon null. */
export async function subscribeAccountPush(): Promise<string | null> {
  const body = await askDevice()
  if (typeof body === 'string') return body
  const { error } = await api.POST('/me/push', { body })
  if (error) return tr('push.failed')
  await storage.set(ACCOUNT, body.token)
  return null
}

/** Coupe toutes les notifications de cet appareil (réglage, déconnexion). */
export async function unsubscribeAccountPush() {
  const token = await storage.get(ACCOUNT)
  if (!token) return
  await storage.remove(ACCOUNT)
  await storage.remove(PAIRS)
  await api.POST('/public/push/unsubscribe', { body: { token } }).catch(() => null)
  if (Platform.OS === 'web') {
    const registration = await navigator.serviceWorker?.getRegistration()
    await (await registration?.pushManager.getSubscription())?.unsubscribe()
  }
}
beforeEndSession.add(unsubscribeAccountPush)

/** À chaque ouverture : jeton renouvelé par le téléphone ou le navigateur, langue changée. */
async function refreshAccountPush() {
  if (!(await storage.get(ACCOUNT)) || !(await allowed())) return
  const body = Platform.OS === 'web' ? await webSubscription() : await nativeSubscription()
  if (typeof body === 'string') return
  const { error } = await api.POST('/me/push', { body })
  if (!error) await storage.set(ACCOUNT, body.token)
}

// ---------- Une paire, sans compte ----------

export async function pairSubscription(convocationId: string): Promise<'OFF' | 'PAIR' | 'ACCOUNT'> {
  if (await accountPushOn()) return 'ACCOUNT'
  return (await pairs())[convocationId] ? 'PAIR' : 'OFF'
}

/** « Me prévenir » depuis le lien de convocation ; rend l'explication en cas d'échec, sinon null. */
export async function subscribePush(convocationId: string): Promise<string | null> {
  const body = await askDevice()
  if (typeof body === 'string') return body
  const { error } = await api.POST('/public/convocations/{id}/push', {
    params: { path: { id: convocationId } },
    body,
  })
  if (error) return tr('push.failed')
  await storage.set(PAIRS, JSON.stringify({ ...(await pairs()), [convocationId]: body.token }))
  return null
}

export async function unsubscribePush(convocationId: string) {
  const { [convocationId]: token, ...rest } = await pairs()
  if (!token) return
  await api.POST('/public/push/unsubscribe', { body: { token } })
  await storage.set(PAIRS, JSON.stringify(rest))
}

// ---------- Notification touchée (app native) ----------

async function onResponse({ actionIdentifier, notification }: Notifications.NotificationResponse) {
  const data = notification.request.content.data as {
    url?: string
    convocationId?: string
    at?: string
  }
  if (data.convocationId && (actionIdentifier === 'CONFIRMED' || actionIdentifier === 'DECLINED'))
    await api
      .POST('/public/convocations/{id}/response', {
        params: { path: { id: data.convocationId } },
        body: { response: actionIdentifier, at: data.at },
      })
      .catch(() => null)
  // Adresse web complète : seul le chemin compte dans l'app
  const path = data.url?.replace(/^https?:\/\/[^/]+/, '')
  if (path?.startsWith('/')) router.push(path as Href)
}

/** Posé une fois à la racine : abonnement tenu à jour, notification touchée qui ouvre la bonne page. */
export function useNotifications() {
  const { data: session } = authClient.useSession()
  const locale = useLocale()
  const userId = session?.user.id
  // biome-ignore lint/correctness/useExhaustiveDependencies: la langue est celle des notifications de l'appareil
  useEffect(() => {
    if (userId) refreshAccountPush().catch(() => null)
  }, [userId, locale])
  useEffect(() => {
    if (Platform.OS === 'web') return
    // App fermée : la notification qui vient de l'ouvrir
    const last = Notifications.getLastNotificationResponse()
    if (last) {
      Notifications.clearLastNotificationResponse()
      onResponse(last)
    }
    const listener = Notifications.addNotificationResponseReceivedListener(onResponse)
    return () => listener.remove()
  }, [])
}
