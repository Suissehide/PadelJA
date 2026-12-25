'use client'

import type { translateLabel } from '@padelja/shared'
import { useEffect, useState } from 'react'
import { useT } from './index'

/**
 * Libellés composés en français par l'API ou les moteurs (« P100 Messieurs », « 2 sets à 6 jeux »).
 * Leur traduction embarque les textes de l'app : chargée à part, et jamais pour un visiteur français.
 */
export function useLabel() {
  const { locale } = useT()
  const [translate, setTranslate] = useState<typeof translateLabel | null>(null)
  useEffect(() => {
    if (locale !== 'fr') import('@padelja/shared').then((m) => setTranslate(() => m.translateLabel))
  }, [locale])
  return (text: string) => (translate ? translate(locale, text) : text)
}
