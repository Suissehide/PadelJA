'use client'
/**
 * Les écrans du site viennent de l'app Expo : ce module remplace `expo-router` par Next.
 * Liens rendus en vraies balises <a> par react-native-web ; les adresses de l'app
 * (connexion, tournoi, inscription…) partent vers NEXT_PUBLIC_APP_URL.
 */
import { notFound, usePathname as useNextPathname, useParams } from 'next/navigation'
import {
  Children,
  cloneElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
  useEffect,
  useState,
} from 'react'
import type { TextProps } from 'react-native'
import { Text, useT } from '@/i18n'
import { barePath, isLocale, type Locale, localePath } from '@/i18n/locales'

export type Href =
  | string
  | { pathname: string; params?: Record<string, string | number | undefined> }

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? ''
const PARAMS_EVENT = 'padelja-params'
/** Premiers segments des routes de l'app (sous-domaine app.) ; `/clubs` seul reste la page vitrine. Même liste dans next.config.ts. */
const APP_ROUTES =
  /^\/(?:(a|affiche|animation|animations|arbitres|auth|balles|bilan|c|caisse|circuits|classement|club-nouveau|club|compte|connexion|convocations|ecrans|espace-club|import|inscription|installer|invitation|jour-j|ligue|ligues|mes-tournois|podium|score|t|tournoi-nouveau|tournoi|tv|verification|widget)(?:\/|$|\?)|clubs\/|\?)/

/** Adresse finale d'un lien : paramètres `[x]` remplacés, routes de l'app et langue préfixées. */
export function resolveHref(href: Href, locale: Locale): string {
  let path: string
  if (typeof href === 'string') path = href
  else {
    const params = { ...href.params }
    path = href.pathname.replace(/\[(\w+)\]/g, (_, k: string) => {
      const v = String(params[k] ?? '')
      delete params[k]
      return encodeURIComponent(v)
    })
    const rest = Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
    if (rest.length) path += `?${new URLSearchParams(rest.map(([k, v]) => [k, String(v)]))}`
  }
  if (path !== '/' && APP_ROUTES.test(path)) return `${APP_URL}${path}`
  return path.startsWith('/') ? localePath(locale, path) : path
}

export function Link({
  href,
  asChild,
  children,
  onPress,
  ...rest
}: Omit<TextProps, 'children'> & { href: Href; asChild?: boolean; children?: ReactNode }) {
  const url = resolveHref(href, useT().locale)
  if (asChild && isValidElement(children)) {
    const child = Children.only(children) as ReactElement<Record<string, unknown>>
    const own = child.props.onPress as ((e: unknown) => void) | undefined
    return cloneElement(child, {
      href: url,
      onPress: (e: unknown) => {
        onPress?.(e as never)
        own?.(e)
      },
    })
  }
  return (
    // @ts-expect-error href : propriété web de react-native-web (rend une balise <a>)
    <Text href={url} onPress={onPress} {...rest}>
      {children}
    </Text>
  )
}

/** Langue de la page affichée, posée par le layout. */
const pageLocale = () => {
  const { lang } = document.documentElement
  return isLocale(lang) ? lang : 'fr'
}

export const router = {
  push: (href: Href) => window.location.assign(resolveHref(href, pageLocale())),
  replace: (href: Href) => window.location.replace(resolveHref(href, pageLocale())),
  back: () => window.history.back(),
  /** Paramètres d'URL mis à jour sans recharger. */
  setParams: (p: Record<string, string | number | undefined>) => {
    const q = new URLSearchParams(window.location.search)
    for (const [k, v] of Object.entries(p))
      v === undefined || v === '' ? q.delete(k) : q.set(k, String(v))
    window.history.replaceState(null, '', `${window.location.pathname}${q.size ? `?${q}` : ''}`)
    window.dispatchEvent(new Event(PARAMS_EVENT))
  },
}

/**
 * Paramètres de la route, puis ceux de l'URL une fois dans le navigateur : la page reste rendue
 * côté serveur (useSearchParams de Next la ferait passer en rendu client seul).
 */
export function useLocalSearchParams<T extends Record<string, string | undefined>>(): T {
  const params = useParams() ?? {}
  const [search, setSearch] = useState<Record<string, string>>({})
  useEffect(() => {
    const read = () => setSearch(Object.fromEntries(new URLSearchParams(window.location.search)))
    read()
    window.addEventListener(PARAMS_EVENT, read)
    return () => window.removeEventListener(PARAMS_EVENT, read)
  }, [])
  return { ...search, ...params } as T
}

/** Adresse sans la langue : la même au rendu serveur (/fr/tarifs) et dans le navigateur (/tarifs). */
export const usePathname = () => barePath(useNextPathname() ?? '/')

export function Unmatched(): never {
  notFound()
}
