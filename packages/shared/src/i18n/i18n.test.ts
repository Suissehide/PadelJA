import { describe, expect, it } from 'vitest'
import { fr } from './fr'
import {
  formatMoney,
  formatOrdinal,
  LOCALES,
  MESSAGES,
  pickLocale,
  translate,
  translateLabel,
  translatePhrase,
  translatePlural,
} from './index'
import { PHRASES } from './phrases'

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
  it('chaque singulier a son pluriel', () => {
    const keys = Object.keys(fr)
    for (const k of keys.filter((x) => x.endsWith('.one')))
      expect(keys, k).toContain(k.replace(/one$/, 'other'))
    expect(translatePlural('fr', 'reg.spots', 0)).toBe('0 place')
    expect(translatePlural('en', 'reg.spots', 0)).toBe('0 spots')
    expect(translatePlural('es', 'reg.spots', 1)).toBe('1 plaza')
  })
  it('traduit les libellés composés par l’API et laisse les noms du club', () => {
    expect(translateLabel('fr', 'P100 Messieurs')).toBe('P100 Messieurs')
    expect(translateLabel('en', 'P25 D · Poule A')).toBe('P25 W · Group A')
    expect(translateLabel('en', 'P100 Messieurs')).toBe('P100 Men')
    expect(translateLabel('es', 'Poule B · T2')).toBe('Grupo B · R2')
    expect(translateLabel('en', '1/8e de finale')).toBe('Round of 16')
    expect(translateLabel('es', '1/8e de finale')).toBe('1/8 de final')
    expect(translateLabel('en', 'Classement 5-8')).toBe('Places 5-8')
    expect(translateLabel('en', 'Piste 3')).toBe('Court 3')
    expect(translateLabel('en', 'Piste Dupont')).toBe('Piste Dupont')
  })
  it('montants et rangs au format de la langue', () => {
    expect(formatMoney('fr', 1250).replace(/\s/g, ' ')).toBe('12,50 €')
    expect(formatMoney('en', 1200)).toBe('€12')
    expect([1, 2, 3, 11, 21].map((n) => formatOrdinal('en', n)).join()).toBe(
      '1st,2nd,3rd,11th,21st',
    )
  })
})

describe('phrases de l’API', () => {
  it('traduit une phrase fixe, une phrase à variables et les valeurs qu’elle contient', () => {
    expect(translatePhrase('en', 'Ligue introuvable')).toBe('League not found')
    expect(translatePhrase('es', '3 matchs non terminés')).toBe('3 partidos sin terminar')
    // Apostrophe droite ou courbe, valeur elle-même traduite
    expect(
      translatePhrase('en', "Set 2 (7-6), jeu décisif : 2 points d'écart sont nécessaires"),
    ).toBe('Set 2 (7-6), tie-break: a 2-point lead is needed')
    expect(translatePhrase('en', 'Impossible de passer de « Brouillon » à « Terminé »')).toBe(
      'Can’t go from “Draft” to “Finished”',
    )
    expect(translatePhrase('en', 'Texte inconnu')).toBeNull()
    expect(translateLabel('en', '2 sets à 6 jeux, jeu décisif à 6-6, point décisif')).toBe(
      '2 sets to 6 games, tie-break at 6-6, golden point',
    )
    expect(translateLabel('es', 'P100 Messieurs · Piste centrale')).toBe(
      'P100 Masculino · Pista central',
    )
  })
  it('garde les mêmes variables dans les trois langues', () => {
    const vars = (s: string) =>
      [...s.matchAll(/\{\w+\}/g)]
        .map((m) => m[0])
        .sort()
        .join()
    for (const [fr, en, es] of PHRASES) {
      expect(vars(en), fr).toBe(vars(fr))
      expect(vars(es), fr).toBe(vars(fr))
    }
  })
})
