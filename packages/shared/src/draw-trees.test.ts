import { describe, expect, it } from 'vitest'
import { drawTrees } from './draw-trees'

const m = (round: number, order: number, section: string) => ({ round, order, section })

describe('drawTrees', () => {
  it('élimination directe : un seul arbre, un tour par colonne', () => {
    const trees = drawTrees([m(2, 0, '1-2'), m(1, 1, '1-4'), m(1, 0, '1-4')])
    expect(trees.map((t) => t.map((r) => r.map((x) => x.order)))).toEqual([[[0, 1], [0]]])
  })

  it('multi-chances à 8 : tableau principal, puis 3-4, 5-8 et 7-8', () => {
    const trees = drawTrees([
      ...[0, 1, 2, 3].map((o) => m(1, o, '1-8')),
      m(2, 0, '1-4'),
      m(2, 1, '1-4'),
      m(2, 2, '5-8'),
      m(2, 3, '5-8'),
      m(3, 0, '1-2'),
      m(3, 1, '3-4'),
      m(3, 2, '5-6'),
      m(3, 3, '7-8'),
    ])
    expect(trees.map((t) => t.map((r) => [r[0]?.section, r.length]))).toEqual([
      [
        ['1-8', 4],
        ['1-4', 2],
        ['1-2', 1],
      ],
      [['3-4', 1]],
      [
        ['5-8', 2],
        ['5-6', 1],
      ],
      [['7-8', 1]],
    ])
  })
})
