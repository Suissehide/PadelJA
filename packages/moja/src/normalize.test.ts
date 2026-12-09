import { describe, expect, it } from 'vitest'
import { normalizeLicence } from './normalize'

describe('normalizeLicence', () => {
  it('nettoie et complète', () => {
    expect(normalizeLicence(' 123 456 ')).toBe('0123456')
    expect(normalizeLicence(9876543)).toBe('9876543')
  })
  it('refuse une licence vide', () => {
    expect(() => normalizeLicence('—')).toThrow()
  })
})
