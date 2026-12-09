import { describe, expect, it } from 'vitest'
import { type EntryPlayer, entryIssues } from './rules'

const p = (o: Partial<EntryPlayer> = {}): EntryPlayer => ({
  name: 'A',
  sex: 'M',
  birthYear: 1990,
  declaredRanking: 500,
  knownRanking: null,
  ...o,
})
const ev = (o = {}) => ({
  gender: 'MEN' as const,
  ageGroup: 'SENIOR' as const,
  sportingYear: 2027,
  ...o,
})

describe('entryIssues', () => {
  it('laisse passer une paire conforme', () => {
    expect(entryIssues(ev(), [p(), p()])).toEqual([])
  })

  it('genre et mixité', () => {
    expect(entryIssues(ev(), [p(), p({ sex: 'F' })])).toHaveLength(1)
    expect(entryIssues(ev({ gender: 'WOMEN' }), [p({ sex: 'F' }), p()])).toHaveLength(1)
    expect(entryIssues(ev({ gender: 'MIXED' }), [p(), p()])).toHaveLength(1)
    expect(entryIssues(ev({ gender: 'MIXED' }), [p(), p({ sex: 'F' })])).toEqual([])
  })

  it('catégorie d’âge par millésime', () => {
    // 2027 - 2014 = 13 ans : U14, peut jouer en seniors (sur-classement jeune)
    expect(entryIssues(ev(), [p({ birthYear: 2014 }), p()])).toEqual([])
    // 8 ans : interdit
    expect(entryIssues(ev(), [p({ birthYear: 2019 }), p()])[0]).toMatch(/trop jeune/)
    // Un senior n'entre pas en +45, un 50 ans oui
    expect(entryIssues(ev({ ageGroup: 'PLUS_45' }), [p(), p({ birthYear: 1977 })])).toHaveLength(1)
    expect(
      entryIssues(ev({ ageGroup: 'PLUS_45' }), [p({ birthYear: 1977 }), p({ birthYear: 1960 })]),
    ).toEqual([])
    // Un U18 n'entre pas en U14 ; un U10 ne monte pas en U16
    expect(
      entryIssues(ev({ ageGroup: 'U14' }), [p({ birthYear: 2010 }), p({ birthYear: 2013 })]),
    ).toHaveLength(1)
    expect(
      entryIssues(ev({ ageGroup: 'U16' }), [p({ birthYear: 2018 }), p({ birthYear: 2012 })]),
    ).toHaveLength(1)
    // Année manquante : bloquante hors seniors seulement
    expect(entryIssues(ev(), [p({ birthYear: null }), p()])).toEqual([])
    expect(
      entryIssues(ev({ ageGroup: 'U18' }), [p({ birthYear: null }), p({ birthYear: 2010 })]),
    ).toHaveLength(1)
  })

  it('classement déclaré comparé à l’import et plancher de poids', () => {
    expect(entryIssues(ev(), [p({ knownRanking: 500 }), p()])).toEqual([])
    expect(entryIssues(ev(), [p({ knownRanking: 120 }), p()])[0]).toMatch(/déclare 500, import 120/)
    // Poids calculé sur l'import quand il existe : 120 + 500 < 1000
    const issues = entryIssues(ev({ minPairWeight: 1000 }), [
      p({ knownRanking: 120, declaredRanking: 120 }),
      p(),
    ])
    expect(issues).toEqual(["Classement : poids 620, minimum de l'épreuve 1000"])
    expect(entryIssues(ev({ minPairWeight: 1000 }), [p({ declaredRanking: null }), p()])).toEqual(
      [],
    )
  })
})
