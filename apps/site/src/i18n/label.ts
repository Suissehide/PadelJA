'use client'

import type { Locale } from '@padelja/shared'
import { useEffect, useState } from 'react'
import { useT } from './index'

type Translate = (locale: Locale, text: string) => string

/**
 * Libellés composés en français par l'API ou les moteurs (« P100 Messieurs », « 2 sets à 6 jeux »),
 * ou questions de l'Académie. Leur traduction embarque les textes de l'app : chargée à part, et
 * jamais pour un visiteur français.
 */
function useShared(name: 'translateLabel' | 'translateAcademy') {
  const { locale } = useT()
  const [translate, setTranslate] = useState<Translate | null>(null)
  useEffect(() => {
    if (locale !== 'fr') import('@padelja/shared').then((m) => setTranslate(() => m[name]))
  }, [locale, name])
  return (text: string) => (translate ? translate(locale, text) : text)
}

export const useLabel = () => useShared('translateLabel')
export const useAcademy = () => useShared('translateAcademy')
