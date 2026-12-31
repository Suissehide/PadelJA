import { afterAll, describe, expect, it } from 'vitest'
import { meetsFormat, minFormat, raiseFormat } from './requirements'
import { getRules, RULES_VERSIONS, registerRules } from './rules'

const SECTIONS = [null, '1-32', '1-16', '1-8', '1-4', '1-2', '3-4', '9-16']

describe('format minimum par tour (chapitre III, juillet 2026)', () => {
  afterAll(() => {
    delete RULES_VERSIONS['2027-2028']
    delete RULES_VERSIONS['sans-specs']
  })

  // poules, 16es, 8es, quarts, demies, finale, 3e place, classement 9-16
  it.each([
    ['P25', [null, null, null, null, null, null, null, null]],
    ['P100', ['D2', 'D2', 'D2', 'D2', 'D2', 'D2', 'D2', 'D2']],
    ['P250', ['D2', 'D2', 'D2', 'D2', 'D2', 'B2', 'D2', 'D2']],
    ['P500', ['D2', 'D2', 'D2', 'D2', 'B2', 'B2', 'D2', 'D2']],
    ['P1000', ['B2', 'B2', 'A2', 'A2', 'A2', 'A2', 'D2', 'D2']],
    ['P2000', ['B1', 'B1', 'A1', 'A1', 'A1', 'A1', 'B1', 'B1']],
    ['P3000', ['B1', 'B1', 'A1', 'A1', 'A1', 'A1', 'B1', 'B1']],
  ])('%s', (category, expected) => {
    expect(SECTIONS.map((s) => minFormat(category, s))).toEqual(expected)
  })

  it('relève un format trop court, laisse un format plus long', () => {
    expect(raiseFormat('D2', 'P500', '1-4')).toBe('B2')
    expect(raiseFormat('D2', 'P500', '1-8')).toBe('D2')
    expect(raiseFormat('A1', 'P500', '1-2')).toBe('A1')
    expect(raiseFormat('E', 'P100', null)).toBe('D2')
    expect(raiseFormat('E', 'P25', '1-2')).toBe('E')
    expect(meetsFormat('C1', 'B2')).toBe(false)
  })

  it('suit la saison du tournoi ; sans ce chapitre, garde celui de 2026-2027', () => {
    const { specs, ...rest } = getRules('2026-2027')
    const p100 = specs?.P100
    if (!p100) throw new Error('P100 absent')
    registerRules('2027-2028', {
      ...rest,
      specs: { ...specs, P100: { ...p100, late: { round: 2, format: 'B2' } } },
    })
    registerRules('sans-specs', rest)
    expect(minFormat('P100', '1-2', '2027-2028')).toBe('B2')
    expect(minFormat('P100', '1-2', '2026-2027')).toBe('D2')
    expect(minFormat('P250', '1-2', 'sans-specs')).toBe('B2')
  })
})
