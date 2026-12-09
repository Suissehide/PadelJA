import { describe, expect, it } from 'vitest'
import {
  ageCategory,
  allowedFormats,
  CURRENT_RULES_VERSION,
  canEnterAgeGroup,
  canRefereeCategory,
  categoryPoints,
  checkDailyLoad,
  getMatchFormat,
  getRules,
  isAllowedStart,
  isCategory,
  isMatchFormat,
  isPairAllowed,
  MATCH_FORMATS,
  maxMatchesPerDay,
  minMatchesPerPair,
  minRest,
  RULES_VERSIONS,
  sportingYearOf,
} from './index'

describe('versions', () => {
  it('saison en cours 2026-2027 ; version inconnue refusée', () => {
    expect(CURRENT_RULES_VERSION).toBe('2026-2027')
    expect(getRules().sportingYear).toBe(2027)
    expect(() => getRules('1999-2000')).toThrow()
  })

  it('un tournoi garde ses règles quand une nouvelle saison est publiée', () => {
    const frozen = getRules('2026-2027')
    RULES_VERSIONS['2027-2028'] = {
      ...frozen,
      version: '2027-2028',
      sportingYear: 2028,
      formats: { ...frozen.formats, A1: { ...frozen.formats.A1, restMin: 120 } },
    }
    try {
      expect(minRest('A1', 1, '2026-2027')).toBe(90)
      expect(minRest('A1', 1, '2027-2028')).toBe(120)
    } finally {
      delete RULES_VERSIONS['2027-2028']
    }
  })
})

describe('catégories', () => {
  it('P25 à P3000 (pas de P1500 en 2027)', () => {
    expect(getRules().categories).toEqual([
      'P25',
      'P50',
      'P100',
      'P250',
      'P500',
      'P1000',
      'P2000',
      'P3000',
    ])
    expect(isCategory('P50')).toBe(true)
    expect(isCategory('P1500')).toBe(false)
    expect(categoryPoints('P250')).toBe(250)
  })

  it('compétence du JAP par catégorie', () => {
    expect(canRefereeCategory('JAP1', 'P100')).toBe(true)
    expect(canRefereeCategory('JAP1', 'P250')).toBe(false)
    expect(canRefereeCategory('JAP2', 'P2000')).toBe(true)
    expect(canRefereeCategory('JAP2', 'P3000')).toBe(false)
    expect(canRefereeCategory('JAP3', 'P3000')).toBe(true)
  })
})

describe('formats de match', () => {
  it('10 formats, de A1 à F', () => {
    expect(MATCH_FORMATS).toHaveLength(10)
    expect(isMatchFormat('B2')).toBe(true)
    expect(isMatchFormat('G')).toBe(false)
  })

  it('compositions conformes au guide', () => {
    expect(getMatchFormat('A1')).toMatchObject({
      sets: 3,
      gamesPerSet: 6,
      tieBreakAt: 6,
      decidingPoint: false,
    })
    expect(getMatchFormat('B2')).toMatchObject({
      sets: 2,
      superTieBreak: true,
      decidingPoint: true,
    })
    expect(getMatchFormat('C1')).toMatchObject({
      gamesPerSet: 4,
      tieBreakAt: 4,
      superTieBreak: true,
    })
    expect(getMatchFormat('D2')).toMatchObject({
      sets: 1,
      gamesPerSet: 9,
      tieBreakAt: 8,
      decidingPoint: true,
    })
    expect(getMatchFormat('E')).toMatchObject({ sets: 0, superTieBreak: true })
    expect(getMatchFormat('F')).toMatchObject({
      gamesPerSet: 4,
      tieBreakAt: 3,
      decidingPoint: true,
    })
    for (const code of MATCH_FORMATS) expect(getMatchFormat(code).durationMin).toBeGreaterThan(0)
  })

  it('jeunes : point décisif obligatoire, sauf format E', () => {
    expect(allowedFormats('U14')).toEqual(['A2', 'B2', 'C2', 'D2', 'E'])
    expect(allowedFormats('SENIOR')).toBe(MATCH_FORMATS)
  })

  it('matchs minimum par paire : 3, ou 5 en E/F', () => {
    expect(minMatchesPerPair('C2')).toBe(3)
    expect(minMatchesPerPair('E')).toBe(5)
    expect(minMatchesPerPair('F')).toBe(5)
  })
})

describe('repos et horaires', () => {
  it('repos minimum selon le format précédent', () => {
    expect(minRest('A2')).toBe(90)
    expect(minRest('B1')).toBe(60)
    expect(minRest('C2')).toBe(30)
    expect(minRest('D1')).toBe(30)
    expect(minRest('F')).toBe(15)
  })

  it('format E : 15 min seulement après 3 matchs consécutifs', () => {
    expect(minRest('E', 1)).toBe(0)
    expect(minRest('E', 2)).toBe(0)
    expect(minRest('E', 3)).toBe(15)
    expect(minRest('E', 6)).toBe(15)
  })

  it('12 h entre deux journées ; pas avant 7 h, rien après minuit', () => {
    expect(getRules().restBetweenDaysMin).toBe(720)
    expect(isAllowedStart(6 * 60 + 59)).toBe(false)
    expect(isAllowedStart(7 * 60)).toBe(true)
    expect(isAllowedStart(23 * 60 + 59)).toBe(true)
    expect(isAllowedStart(24 * 60)).toBe(false)
  })
})

describe('matchs par jour', () => {
  it('2 matchs : formats au choix', () => {
    expect(checkDailyLoad(['A1', 'E'])).toEqual([])
  })
  it('3 matchs : pas de E/F, 2 A au maximum', () => {
    expect(checkDailyLoad(['A1', 'A2', 'B1'])).toEqual([])
    expect(checkDailyLoad(['A1', 'A2', 'A1'])).toHaveLength(1)
    expect(checkDailyLoad(['A1', 'B1', 'F'])).toHaveLength(1)
  })
  it('4 matchs : 1 C/D obligatoire, 2 A au maximum', () => {
    expect(checkDailyLoad(['A1', 'A1', 'B1', 'C1'])).toEqual([])
    expect(checkDailyLoad(['B1', 'B1', 'B1', 'B1'])).toHaveLength(1)
  })
  it('5 matchs : pas de A, 3 C/D minimum, 2 B au maximum', () => {
    expect(checkDailyLoad(['B1', 'B2', 'C1', 'C2', 'D1'])).toEqual([])
    expect(checkDailyLoad(['A1', 'B1', 'C1', 'C2', 'D1'])).toHaveLength(1)
    expect(checkDailyLoad(['B1', 'B1', 'B1', 'C1', 'D1'])).toHaveLength(2)
  })
  it('6 matchs : C/D uniquement ; 7 et plus : E/F avec 2 C/D au maximum', () => {
    expect(checkDailyLoad(Array(6).fill('D2'))).toEqual([])
    expect(checkDailyLoad(['B1', 'C1', 'C1', 'C1', 'C1', 'C1'])).toHaveLength(1)
    expect(checkDailyLoad(['E', 'E', 'E', 'E', 'E', 'C1', 'C2'])).toEqual([])
    expect(checkDailyLoad(['E', 'E', 'E', 'E', 'C1', 'C2', 'D1'])).toHaveLength(1)
  })
  it('maximum par jour pour un format unique', () => {
    expect(maxMatchesPerDay('A1')).toBe(2)
    expect(maxMatchesPerDay('B2')).toBe(3)
    expect(maxMatchesPerDay('C1')).toBe(6)
    expect(maxMatchesPerDay('E')).toBeNull()
  })
})

describe('âges et genres', () => {
  it('année sportive : bascule au 1er septembre', () => {
    expect(sportingYearOf(new Date('2026-08-31'))).toBe(2026)
    expect(sportingYearOf(new Date('2026-09-01'))).toBe(2027)
  })

  it('catégorie d’âge par millésime, cas limites', () => {
    expect(ageCategory(1982, 2027)).toBe('PLUS_45')
    expect(ageCategory(1983, 2027)).toBe('SENIOR')
    expect(ageCategory(1972, 2027)).toBe('PLUS_55')
    expect(ageCategory(2013, 2027)).toBe('U14')
    expect(ageCategory(2008, 2027)).toBe('SENIOR')
    expect(ageCategory(2009, 2027)).toBe('U18')
    expect(ageCategory(2018, 2027)).toBe('U10')
    expect(ageCategory(2019, 2027)).toBeNull()
  })

  it('sur-classement : un +55 joue en +45 ou seniors, un U10 jusqu’en U14', () => {
    expect(canEnterAgeGroup('PLUS_55', 'PLUS_45')).toBe(true)
    expect(canEnterAgeGroup('PLUS_55', 'SENIOR')).toBe(true)
    expect(canEnterAgeGroup('SENIOR', 'PLUS_45')).toBe(false)
    expect(canEnterAgeGroup('U10', 'U14')).toBe(true)
    expect(canEnterAgeGroup('U10', 'U16')).toBe(false)
    expect(canEnterAgeGroup('U16', 'U14')).toBe(false)
    expect(canEnterAgeGroup('U16', 'SENIOR')).toBe(true)
  })

  it('composition de paire selon le genre', () => {
    expect(isPairAllowed('MIXED', ['M', 'F'])).toBe(true)
    expect(isPairAllowed('MIXED', ['F', 'F'])).toBe(false)
    expect(isPairAllowed('WOMEN', ['F', 'F'])).toBe(true)
    expect(isPairAllowed('MEN', ['M', 'F'])).toBe(false)
    expect(isPairAllowed('MEN', ['M', 'F'], true)).toBe(true)
  })
})

describe('bascule de saison (PJA-80)', () => {
  it('active une version connue pour les nouveaux tournois, refuse une inconnue', async () => {
    const {
      activateRules,
      currentRulesVersion,
      registerRules,
      getRules: rules,
    } = await import('./rules')
    expect(() => activateRules('2099-2100')).toThrow()
    registerRules('2027-2028', { ...rules('2026-2027'), sportingYear: 2028 })
    activateRules('2027-2028')
    expect(currentRulesVersion()).toBe('2027-2028')
    expect(rules().sportingYear).toBe(2028)
    expect(rules('2026-2027').sportingYear).toBe(2027)
    activateRules('2026-2027')
  })
})
