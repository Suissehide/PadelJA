import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'

/** Petites préférences locales (club choisi, invitation en attente) : localStorage sur le web, stockage sécurisé sur téléphone. */
export const storage = {
  get: (key: string) =>
    Platform.OS === 'web'
      ? Promise.resolve(localStorage.getItem(key))
      : SecureStore.getItemAsync(key),
  set: (key: string, value: string) =>
    Platform.OS === 'web'
      ? Promise.resolve(localStorage.setItem(key, value))
      : SecureStore.setItemAsync(key, value),
  remove: (key: string) =>
    Platform.OS === 'web'
      ? Promise.resolve(localStorage.removeItem(key))
      : SecureStore.deleteItemAsync(key),
}

export const CURRENT_CLUB = 'padelja_club'
export const PENDING_INVITATION = 'padelja_invitation'
/** Page réservée ouverte sans être connecté : on y revient après la connexion. */
export const PENDING_RETURN = 'padelja_return'
export const MOJA_TEMPLATES = 'padelja_moja_templates'
/** Bandeau « Installer l'app » fermé : date de fermeture (ms). */
export const INSTALL_BANNER_CLOSED = 'padelja_install_banner'

const clubListeners = new Set<() => void>()
/** Club courant : le menu du club, déjà à l'écran, suit le changement (ou un nouveau nom). */
export async function chooseClub(id: string) {
  await storage.set(CURRENT_CLUB, id)
  for (const listener of clubListeners) listener()
}
export function onClubChange(listener: () => void) {
  clubListeners.add(listener)
  return () => void clubListeners.delete(listener)
}
