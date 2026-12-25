'use client'

import { type ReactNode, useEffect, useState } from 'react'
import { LocaleProvider } from './index'
import { isLocale, type Locale } from './locales'

/** Langue lue dans l'adresse une fois dans le navigateur (page 404, commune à toutes les langues). */
export function PathLocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>('fr')
  useEffect(() => {
    const first = window.location.pathname.split('/')[1] ?? ''
    if (!isLocale(first)) return
    document.documentElement.lang = first
    setLocale(first)
  }, [])
  return <LocaleProvider locale={locale}>{children}</LocaleProvider>
}
