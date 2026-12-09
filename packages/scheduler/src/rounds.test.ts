import { describe, expect, it } from 'vitest'
import { minRotations } from './rounds'

describe('minRotations', () => {
  it('arrondit au supérieur', () => {
    expect(minRotations(42, 4)).toBe(11)
    expect(minRotations(8, 4)).toBe(2)
  })
  it('refuse zéro piste', () => {
    expect(() => minRotations(4, 0)).toThrow()
  })
})
