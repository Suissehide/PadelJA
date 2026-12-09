import { describe, expect, it } from 'vitest'
import { circuitStandings, type StageResult } from './standings'

const r = (player: string, place: number, group = 'Messieurs'): StageResult => ({
  group,
  player,
  name: player,
  place,
})

describe('classement de circuit (PJA-98)', () => {
  it('4 étapes dans 3 clubs : cumul après chaque étape, points gardés en changeant de partenaire', () => {
    const scale = [100, 60, 40, 40]
    // étape 1 (club A) : Alex/Ben gagnent, Chris/Dan finalistes
    const s1 = [r('alex', 1), r('ben', 1), r('chris', 2), r('dan', 2)]
    // étape 2 (club B) : Alex change de partenaire (avec Dan) et regagne
    const s2 = [r('alex', 1), r('dan', 1), r('ben', 2), r('chris', 2)]
    // étape 3 (club C) : Ben et Chris gagnent ; Eve joue en Dames
    const s3 = [r('ben', 1), r('chris', 1), r('alex', 3), r('dan', 3), r('eve', 1, 'Dames')]
    // étape 4 (club A) : 9e place hors barème : points de participation
    const s4 = [r('alex', 9), r('ben', 9)]

    const after1 = circuitStandings([s1], scale, 5, 2)[0]
    expect(after1?.rows.map((x) => [x.name, x.points, x.rank])).toEqual([
      ['alex', 100, 1],
      ['ben', 100, 1],
      ['chris', 60, 3],
      ['dan', 60, 3],
    ])
    const all = circuitStandings([s1, s2, s3, s4], scale, 5, 2)
    const men = all.find((g) => g.label === 'Messieurs')
    expect(men?.rows.map((x) => [x.name, x.points, x.stages, x.qualified])).toEqual(
      [
        ['alex', 245, 4, true],
        ['ben', 265, 4, true],
        ['chris', 220, 3, false],
        ['dan', 200, 3, false],
      ].sort((a, b) => Number(b[1]) - Number(a[1])),
    )
    expect(all.find((g) => g.label === 'Dames')?.rows[0]).toMatchObject({
      name: 'eve',
      points: 100,
    })
  })
})
