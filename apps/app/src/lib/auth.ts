import { expoClient, getSetCookie } from '@better-auth/expo/client'
import { emailOTPClient, magicLinkClient } from 'better-auth/client/plugins'
import { createAuthClient } from 'better-auth/react'
import * as Linking from 'expo-linking'
import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'
import { setDevUser } from './devUser'
import { getLocale } from './i18n'

export const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000'
export const STORAGE_PREFIX = 'padelja'

/**
 * Client Better Auth (PJA-13). Sur téléphone, le cookie de session vit dans le stockage sécurisé
 * et Google / Apple s'ouvrent dans le navigateur système ; sur le web, cookie du navigateur.
 */
export const authClient = createAuthClient({
  baseURL: API_URL,
  fetchOptions: {
    credentials: 'include',
    // E-mail de connexion dans la langue de l'interface
    onRequest: (context) => {
      context.headers.set('accept-language', getLocale())
    },
  },
  plugins: [
    expoClient({ scheme: 'padelja', storagePrefix: STORAGE_PREFIX, storage: SecureStore }),
    magicLinkClient(),
    emailOTPClient(),
  ],
})

/** Adresse de retour après le lien magique ou Google / Apple : l'app si elle est installée, la page web sinon. */
export function authCallbackURL() {
  return Platform.OS === 'web' ? `${window.location.origin}/` : Linking.createURL('/auth')
}

/** En-têtes d'authentification pour l'API : cookie du stockage sécurisé sur téléphone (le navigateur s'en charge sur le web). */
export async function authHeaders(): Promise<Record<string, string>> {
  if (Platform.OS === 'web') return {}
  const cookie = await authClient.getCookie()
  return cookie ? { cookie } : {}
}

/**
 * Lien magique ouvert sur le téléphone : l'API renvoie vers padelja://auth?cookie=… ; on range ce cookie
 * comme le fait le plugin expo après Google / Apple, puis on prévient le client que la session a changé.
 */
export async function storeSessionFromDeepLink(setCookie: string) {
  const key = `${STORAGE_PREFIX}_cookie`
  const previous = (await SecureStore.getItemAsync(key)) ?? undefined
  await SecureStore.setItemAsync(key, getSetCookie(setCookie, previous))
  await authClient.getSession({ query: { disableCookieCache: true } })
}

/** À faire avant la fin de session, tant que le compte est connu (couper les notifications de l'appareil). */
export const beforeEndSession = new Set<() => Promise<unknown>>()

/**
 * Fin de session (déconnexion, compte supprimé) : session et cookie effacés côté serveur, cookie et
 * cache de session effacés sur le téléphone même si l'API ne répond pas, compte de dev coupé.
 */
export async function endSession() {
  await Promise.all([...beforeEndSession].map((run) => run().catch(() => null)))
  await setDevUser(false)
  await authClient.signOut().catch(() => null)
  if (Platform.OS !== 'web') {
    await SecureStore.deleteItemAsync(`${STORAGE_PREFIX}_cookie`)
    await SecureStore.deleteItemAsync(`${STORAGE_PREFIX}_session_data`)
  }
  await authClient.getSession({ query: { disableCookieCache: true } }).catch(() => null)
}
