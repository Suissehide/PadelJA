import Storage from 'expo-sqlite/kv-store'

/** Stockage durable sur téléphone : SQLite. Le web a sa version (kv.web.ts), sans SQLite à embarquer. */
export const kv = {
  get: (k: string) => Storage.getItem(k),
  set: (k: string, v: string) => Storage.setItem(k, v),
}
