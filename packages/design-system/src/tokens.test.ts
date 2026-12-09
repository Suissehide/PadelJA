import { describe, expect, it } from 'vitest'
import { colors, colorsNuit, contrastRatio } from './tokens'

describe('contrastes', () => {
  it('encre sur papier et blanc : AAA (≥ 7:1)', () => {
    expect(contrastRatio(colors.encre, colors.papier)).toBeGreaterThanOrEqual(7)
    expect(contrastRatio(colors.encre, colors.blanc)).toBeGreaterThanOrEqual(7)
  })
  it('texte blanc sur les aplats bleu et orange : AA (≥ 4,5:1)', () => {
    expect(contrastRatio(colors.blanc, colors.piste)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(colors.blanc, colors.alerte)).toBeGreaterThanOrEqual(4.5)
  })
  it('mode nuit : craie sur nuit ≥ 7:1', () => {
    expect(contrastRatio(colorsNuit.encre, colorsNuit.papier)).toBeGreaterThanOrEqual(7)
  })
})
