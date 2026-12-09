import { describe, expect, it } from 'vitest'
import { isTenupConnectorEnabled } from './data-source'

describe("connecteur Ten'Up", () => {
  it('désactivé par défaut', () => {
    expect(isTenupConnectorEnabled({})).toBe(false)
    expect(isTenupConnectorEnabled({ TENUP_CONNECTOR_ENABLED: '1' })).toBe(false)
    expect(isTenupConnectorEnabled({ TENUP_CONNECTOR_ENABLED: 'true' })).toBe(true)
  })
})
