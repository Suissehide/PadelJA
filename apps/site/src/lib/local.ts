/** Données des outils sans compte, gardées dans le navigateur. */
export const local = {
  get<T>(key: string, fallback: T): T {
    if (typeof localStorage === 'undefined') return fallback
    try {
      const v = localStorage.getItem(`padelja-outil-${key}`)
      return v ? (JSON.parse(v) as T) : fallback
    } catch {
      return fallback
    }
  },
  set(key: string, value: unknown) {
    localStorage.setItem(`padelja-outil-${key}`, JSON.stringify(value))
  },
}
