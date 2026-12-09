import { storage } from './storage'

/** Support « en tant que » (PJA-78) : compte ciblé, envoyé à l'API dans l'en-tête x-impersonate. */
export type Impersonation = { userId: string; email: string }
const KEY = 'padelja_impersonate'
let current: Impersonation | null = null
const listeners = new Set<(i: Impersonation | null) => void>()
const ready = storage.get(KEY).then((v) => {
  current = v ? JSON.parse(v) : null
})

export async function impersonation() {
  await ready
  return current
}
export async function setImpersonation(i: Impersonation | null) {
  current = i
  await (i ? storage.set(KEY, JSON.stringify(i)) : storage.remove(KEY))
  for (const l of listeners) l(i)
}
export function onImpersonation(l: (i: Impersonation | null) => void) {
  listeners.add(l)
  ready.then(() => l(current))
  return () => listeners.delete(l)
}
