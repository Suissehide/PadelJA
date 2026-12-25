'use client'

import dynamic from 'next/dynamic'
import {
  Children,
  cloneElement,
  createContext,
  Fragment,
  isValidElement,
  type ReactElement,
  type ReactNode,
  useContext,
  useMemo,
} from 'react'
import { Text as RawText, type TextProps } from 'react-native'
import { type Dictionary, format, INTL, type Locale, type Vars } from './locales'

const Context = createContext<{ locale: Locale; dictionary: Dictionary | null }>({
  locale: 'fr',
  dictionary: null,
})

/** Pose la langue et ses textes ; utilisé par EnProvider et EsProvider. */
export function Texts({
  locale,
  dictionary,
  children,
}: {
  locale: Locale
  dictionary: Dictionary | null
  children: ReactNode
}) {
  const value = useMemo(() => ({ locale, dictionary }), [locale, dictionary])
  return <Context.Provider value={value}>{children}</Context.Provider>
}

// Un fichier par langue, chargé seulement par les visiteurs qui la lisent
const EnProvider = dynamic(() => import('./EnProvider'))
const EsProvider = dynamic(() => import('./EsProvider'))

export function LocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  if (locale === 'en') return <EnProvider>{children}</EnProvider>
  if (locale === 'es') return <EsProvider>{children}</EsProvider>
  return (
    <Texts locale="fr" dictionary={null}>
      {children}
    </Texts>
  )
}

/** `t('{n} matchs', { n })` : le texte français sert de clé. */
export function useT() {
  const { locale, dictionary } = useContext(Context)
  return useMemo(() => {
    const t = (text: string, vars?: Vars) => format(dictionary, text, vars)
    return Object.assign(t, { locale, intl: INTL[locale] })
  }, [locale, dictionary])
}

/** Traduit les textes fixes d'un contenu, en gardant ses espaces, ses liens et ses valeurs. */
function translateChildren(children: ReactNode, t: (text: string) => string): ReactNode {
  if (typeof children === 'string') {
    const text = children.trim()
    return text ? children.replace(text, () => t(text)) : children
  }
  if (Array.isArray(children)) return Children.map(children, (c) => translateChildren(c, t))
  if (isValidElement(children) && children.type === Fragment) {
    const el = children as ReactElement<{ children?: ReactNode }>
    return cloneElement(el, undefined, translateChildren(el.props.children, t))
  }
  return children
}

/**
 * `Text` des pages du site : ses textes fixes sont traduits d'après leur version française.
 * Phrase avec une valeur au milieu : `t('… {n} …', { n })`. Donnée saisie (nom d'un club) : `RawText`.
 */
export function Text({ children, ...props }: TextProps) {
  const t = useT()
  return <RawText {...props}>{translateChildren(children, t)}</RawText>
}

export { RawText }
