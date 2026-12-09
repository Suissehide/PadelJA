import { describe, expect, it } from 'vitest'
import { toMsisdn } from './sms.service'

describe('toMsisdn', () => {
  it('normalise les mobiles et refuse fixes et numéros invalides', () => {
    expect(toMsisdn('06 12 34 56 78')).toBe('33612345678')
    expect(toMsisdn('+33 7 12 34 56 78')).toBe('33712345678')
    expect(toMsisdn('0041791234567')).toBe('41791234567')
    expect(toMsisdn('01 23 45 67 89')).toBeNull()
    expect(toMsisdn('12')).toBeNull()
    expect(toMsisdn(null)).toBeNull()
  })
})
