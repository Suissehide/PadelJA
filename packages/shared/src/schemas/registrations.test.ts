import { describe, expect, it } from 'vitest'
import { licenceSchema, pairWeight, wildcardNumbers } from './registrations'

describe('inscriptions', () => {
  it('licence normalisée', () => {
    expect(licenceSchema.parse(' 123 456 ')).toBe('0123456')
    expect(licenceSchema.safeParse('abc').success).toBe(false)
  })
  it('poids et numéros de WC par poids', () => {
    expect(pairWeight([100, 250])).toBe(350)
    expect(pairWeight([100, null])).toBeNull()
    const n = wildcardNumbers([
      { id: 'a', weight: 900 },
      { id: 'b', weight: null },
      { id: 'c', weight: 300 },
    ])
    expect([n.get('c'), n.get('a'), n.get('b')]).toEqual([1, 2, 3])
  })
})
