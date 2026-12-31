import { type Href, router, useGlobalSearchParams, usePathname } from 'expo-router'
import { useEffect } from 'react'
import { Platform } from 'react-native'
import { PENDING_RETURN, storage } from './storage'

/**
 * Pages ouvertes sans compte (accueil, connexion, pages joueurs et écrans publics) : une 401 y est normale
 * (appel facultatif à /me, /clubs…), on n'y renvoie pas vers la connexion.
 */
const PUBLIC = new Set([
  '',
  'connexion',
  'auth',
  'invitation',
  'a',
  'c',
  't',
  'tv',
  'clubs',
  'inscription',
  'ligue',
  'score',
  'verification',
  'widget',
  'affiche',
  'podium',
  'introuvable',
  'supprime',
  'design',
])

let current = '/'
let redirecting = false

/** Garde l'adresse de la page affichée (chemin + paramètres) pour y revenir après la connexion. */
export function useTrackRoute() {
  const pathname = usePathname()
  const params = useGlobalSearchParams()
  useEffect(() => {
    if (Platform.OS === 'web') return
    const inPath = new Set(pathname.split('/'))
    const query = Object.entries(params)
      .filter(([, v]) => typeof v === 'string' && !inPath.has(v))
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
      .join('&')
    current = query ? `${pathname}?${query}` : pathname
  }, [pathname, params])
}

export function currentPath() {
  return Platform.OS === 'web' ? window.location.pathname + window.location.search : current
}

/** Adresse interne sûre (pas d'URL externe ni `//hôte`). */
const safe = (path: string | null | undefined) =>
  path?.startsWith('/') && !path.startsWith('//') ? path : null

/**
 * « Connexion requise » (401 AUTH_REQUIRED) sur une page réservée : on retient la page puis on ouvre /connexion.
 */
export async function requireLogin() {
  const path = currentPath()
  if (redirecting || PUBLIC.has(path.split(/[/?]/)[1] ?? '')) return
  redirecting = true
  setTimeout(() => {
    redirecting = false
  }, 2000)
  await storage.set(PENDING_RETURN, path)
  router.replace('/connexion')
}

/** Page à rouvrir après la connexion (puis oubliée), sinon l'accueil. */
export async function takePendingReturn() {
  const path = safe(await storage.get(PENDING_RETURN))
  await storage.remove(PENDING_RETURN)
  return path
}

/** « Retour » sans se connecter : on oublie la page demandée (l'accueil, réservé, renverrait ici). */
export async function cancelLogin() {
  await takePendingReturn()
  if (router.canGoBack()) router.back()
}

/** Fin de connexion depuis /connexion : retour à la page demandée, sinon l'accueil de l'espace. */
export async function leaveLogin(home: Href = '/') {
  router.replace(((await takePendingReturn()) ?? home) as Href)
}
