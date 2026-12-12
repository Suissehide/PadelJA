import { describe, expect, it } from 'vitest'
import { hexToHsv, hsvToHex } from './color'

describe('conversions hex ↔ teinte/saturation/valeur', () => {
  it('couleurs primaires', () => {
    expect(hexToHsv('#ff0000')).toEqual({ h: 0, s: 1, v: 1 })
    expect(hsvToHex({ h: 120, s: 1, v: 1 })).toBe('#00ff00')
    expect(hsvToHex({ h: 240, s: 1, v: 0.5 })).toBe('#000080')
  })
  it('aller-retour sans perte sur les teintes du club', () => {
    for (const hex of ['#0068ad', '#00603a', '#ab1f24', '#5d3c96', '#a34400', '#111111', '#ffffff'])
      expect(hsvToHex(hexToHsv(hex))).toBe(hex)
  })
})
