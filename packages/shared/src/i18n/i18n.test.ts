import { describe, expect, it } from 'vitest'
import { fr } from './fr'
import { LOCALES, MESSAGES, pickLocale, translate } from './index'

describe('traductions (PJA-101)', () => {
  it('chaque langue a toutes les clés du français, sans texte vide', () => {
    for (const l of LOCALES) {
      expect(Object.keys(MESSAGES[l]).sort()).toEqual(Object.keys(fr).sort())
      for (const v of Object.values(MESSAGES[l])) expect(v.trim()).not.toBe('')
    }
  })
  it('les variables sont les mêmes dans chaque langue', () => {
    const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join()
    for (const l of LOCALES)
      for (const [k, v] of Object.entries(fr))
        expect(vars(MESSAGES[l][k as keyof typeof fr]), `${l} ${k}`).toBe(vars(v))
  })
  it('choisit la langue et remplace les variables', () => {
    expect(pickLocale('es-ES,es;q=0.9')).toBe('es')
    expect(pickLocale('de-DE', 'en-GB')).toBe('en')
    expect(pickLocale('de-DE')).toBe('fr')
    expect(translate('en', 'public.pool', { event: 'P100 Men', name: 'A' })).toBe(
      'P100 Men · Group A',
    )
  })
})
