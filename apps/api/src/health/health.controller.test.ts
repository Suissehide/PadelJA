import { describe, expect, it } from 'vitest'
import { HealthController } from './health.controller'

describe('GET /health', () => {
  it('répond ok', () => {
    expect(new HealthController().check()).toEqual({ status: 'ok' })
  })
})
