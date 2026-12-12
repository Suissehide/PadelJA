import {
  formatDateTime,
  type Locale,
  type MessageKey,
  pickLocale,
  translate,
} from '@padelja/shared'
import { useCallback, useSyncExternalStore } from 'react'
import { Platform } from 'react-native'
import { storage } from './storage'

const KEY = 'padelja_locale'
const device = () =>
  Platform.OS === 'web' ? navigator.language : Intl.DateTimeFormat().resolvedOptions().locale

/** Langue de l'interface (PJA-101) : choix de l'utilisateur, sinon langue du téléphone ou du navigateur. */
let current: Locale = pickLocale(device())
const listeners = new Set<() => void>()
storage.get(KEY).then((saved) => {
  if (saved) setLocale(pickLocale(saved))
})

export function setLocale(l: Locale) {
  current = l
  storage.set(KEY, l)
  for (const f of listeners) f()
}

export function useLocale() {
  return useSyncExternalStore(
    (f) => {
      listeners.add(f)
      return () => listeners.delete(f)
    },
    () => current,
  )
}

/** `t('public.notFound')`, `t('public.pool', { event, name })`, `t.date(iso, options)`. */
export function useT() {
  const locale = useLocale()
  const t = useCallback(
    (key: MessageKey, vars?: Record<string, string | number>) => translate(locale, key, vars),
    [locale],
  )
  return Object.assign(t, {
    locale,
    date: (iso: string | Date, opts: Intl.DateTimeFormatOptions) =>
      formatDateTime(locale, iso, opts),
  })
}

/** Jour d'un tournoi (« 2026-12-15 » → « 15 décembre ») : date sans heure, lue en UTC pour ne pas glisser d'un jour. */
export function publicDay(t: ReturnType<typeof useT>, isoDay: string) {
  return t.date(isoDay, { day: 'numeric', month: 'long', timeZone: 'UTC' })
}
