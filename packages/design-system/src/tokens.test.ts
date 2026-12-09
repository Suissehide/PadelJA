import { describe, expect, it } from 'vitest'
import { clubPalette, colors, colorsNuit, contrastRatio } from './tokens'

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

describe('couleur du club', () => {
  it('une couleur claire est assombrie jusqu’à ≥ 4,5:1 sur papier et sous texte blanc', () => {
    const p = clubPalette(colors, '#ffe600')
    expect(p.piste).not.toBe('#ffe600')
    expect(contrastRatio(p.piste, colors.papier)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(colors.blanc, p.piste)).toBeGreaterThanOrEqual(4.5)
  })
  it('une couleur déjà lisible est gardée telle quelle ; mode nuit éclairci', () => {
    expect(clubPalette(colors, '#1a4d2e').piste).toBe('#1a4d2e')
    expect(
      contrastRatio(clubPalette(colorsNuit, '#1a4d2e').piste, colorsNuit.papier),
    ).toBeGreaterThanOrEqual(4.5)
    expect(clubPalette(colors, 'rouge')).toBe(colors)
  })
})

describe('texte sur aplat (couleur du fond)', () => {
  it('papier sur bleu, orange, encre : ≥ 4,5:1, jour comme nuit', () => {
    for (const p of [colors, colorsNuit])
      for (const fill of [p.piste, p.alerte, p.encre])
        expect(contrastRatio(p.papier, fill)).toBeGreaterThanOrEqual(4.5)
  })
  it('nuit : texte encre sur surface ≥ 7:1', () => {
    expect(contrastRatio(colorsNuit.encre, colorsNuit.blanc)).toBeGreaterThanOrEqual(7)
  })
})
