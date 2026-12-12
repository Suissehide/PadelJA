import { useEffect, useState } from 'react'
import { storage } from './storage'

/** Dev : compte du seed utilisé comme connexion quand aucune session n'existe (en-tête `x-dev-user-id`). */
const DEV_USER_ID = process.env.EXPO_PUBLIC_DEV_USER_ID
const DEV_USER_OFF = 'padelja_dev_user_off'

let off: boolean | null = null

/**
 * Identifiant du compte de dev, sauf après une déconnexion ou une suppression de compte : sans ce
 * verrou, l'en-tête reconnecterait aussitôt sur le compte du seed. Retour possible depuis /connexion.
 */
export async function devUserId(): Promise<string | undefined> {
  if (!DEV_USER_ID) return undefined
  if (off === null) off = (await storage.get(DEV_USER_OFF)) === '1'
  return off ? undefined : DEV_USER_ID
}

export async function setDevUser(enabled: boolean) {
  if (!DEV_USER_ID) return
  off = !enabled
  if (enabled) await storage.remove(DEV_USER_OFF)
  else await storage.set(DEV_USER_OFF, '1')
}

/** Le compte de dev est-il configuré (variable d'environnement), et actif. */
export function useDevUser() {
  const [active, setActive] = useState(false)
  useEffect(() => {
    devUserId().then((id) => setActive(Boolean(id)))
  }, [])
  return { configured: Boolean(DEV_USER_ID), active }
}
