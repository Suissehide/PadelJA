import { Platform } from 'react-native'

/** Données des outils sans compte, gardées dans le navigateur (web uniquement). */
export const local = {
  get<T>(key: string, fallback: T): T {
    if (Platform.OS !== 'web') return fallback
    try {
      const v = localStorage.getItem(`padelja-outil-${key}`)
      return v ? (JSON.parse(v) as T) : fallback
    } catch {
      return fallback
    }
  },
  set(key: string, value: unknown) {
    if (Platform.OS === 'web') localStorage.setItem(`padelja-outil-${key}`, JSON.stringify(value))
  },
}
