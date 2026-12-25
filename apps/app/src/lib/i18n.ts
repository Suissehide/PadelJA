import {
  formatDateTime,
  formatMoney,
  formatNumber,
  formatOrdinal,
  INTL,
  type Locale,
  MESSAGES,
  type MessageKey,
  type PluralKey,
  pickLocale,
  translate,
  translateLabel,
  translatePlural,
  type Vars,
} from '@padelja/shared'
import { createElement, Fragment, type ReactNode, useMemo, useSyncExternalStore } from 'react'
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

/** Langue en cours hors d'un composant (appels à l'API, messages d'erreur). */
export const getLocale = () => current
/** Adresse d'une image ou d'un agenda ouvert par le navigateur, qui ne connaît pas la langue de l'app. */
export const withLang = (url: string) =>
  current === 'fr' ? url : `${url}${url.includes('?') ? '&' : '?'}lang=${current}`
/** Message d'une erreur de l'API par son code, si la langue en cours n'est pas le français. */
export function errorText(code: unknown): string | null {
  const key = `error.${code}`
  return current !== 'fr' && key in MESSAGES.fr ? tr(key as MessageKey) : null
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

/** Les fonctions de traduction, pour une langue lue à chaque appel. */
const translator = (locale: () => Locale) =>
  Object.assign((key: MessageKey, vars?: Vars) => translate(locale(), key, vars), {
    n: (key: PluralKey, n: number, vars?: Vars) => translatePlural(locale(), key, n, vars),
    date: (iso: string | Date, opts: Intl.DateTimeFormatOptions) =>
      formatDateTime(locale(), iso, opts),
    num: (n: number) => formatNumber(locale(), n),
    money: (cents: number, opts?: { cents?: boolean }) => formatMoney(locale(), cents, opts),
    ord: (n: number) => formatOrdinal(locale(), n),
    label: (label: string | null | undefined) => (label ? translateLabel(locale(), label) : ''),
    rich: (key: MessageKey, nodes: Record<string, ReactNode>) =>
      translate(locale(), key)
        .split(/\{(\w+)\}/)
        .map((part, i) =>
          // Un morceau sur deux est un nom de variable
          createElement(Fragment, { key: `${i}-${part}` }, i % 2 ? nodes[part] : part),
        ),
  })

/**
 * Textes dans la langue en cours, dans un composant ou en dehors. Les écrans sont remontés quand la
 * langue change (`screenLayout` de `_layout.tsx`). Dans une constante de module, passer par un
 * accesseur (`get label() { return tr('…') }`) : sinon la langue du chargement resterait figée.
 */
export const tr = translator(() => current)
/** Étiquette de langue pour `Intl` et `toLocaleString`. */
export const localeTag = () => INTL[current]

/**
 * `t('public.notFound')`, `t('public.pool', { event, name })`, et selon la langue : `t.n` (pluriel),
 * `t.date`, `t.num`, `t.money`, `t.ord` (rang), `t.label` (libellé ou phrase de l'API), `t.rich`
 * (un élément React à la place d'une variable, un lien par exemple).
 */
export function useT() {
  const locale = useLocale()
  return useMemo(
    () =>
      Object.assign(
        translator(() => locale),
        { locale },
      ),
    [locale],
  )
}
export type T = ReturnType<typeof useT>

/** Jour d'un tournoi (« 2026-12-15 » → « 15 décembre ») : date sans heure, lue en UTC pour ne pas glisser d'un jour. */
export function publicDay(t: T, isoDay: string) {
  return t.date(isoDay, { day: 'numeric', month: 'long', timeZone: 'UTC' })
}
/** Échéance complète : « vendredi 15 janvier 2027 à 18:00 ». */
export const longDateTime = (t: T, iso: string) =>
  t.date(iso, { dateStyle: 'full', timeStyle: 'short' })
/** « 14:30 ». */
export const hourMinute = (t: T, iso: string | Date) =>
  t.date(iso, { hour: '2-digit', minute: '2-digit' })
