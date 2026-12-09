import { describe, expect, it } from 'vitest'
import { isCategory } from './categories'

describe('catégories FFT', () => {
  it('reconnaît les catégories officielles', () => {
    expect(isCategory('P100')).toBe(true)
    expect(isCategory('P50')).toBe(false)
  })
})
