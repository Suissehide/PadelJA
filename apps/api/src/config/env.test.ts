import { describe, expect, it } from 'vitest'
import { loadEnv } from './env'

describe('loadEnv', () => {
  it('traite une variable vide comme absente (réglages facultatifs du compose)', () => {
    const env = loadEnv({ SMTP_URL: '', SENTRY_DSN: '', SMS_SENDER: '', PUBLIC_RATE_LIMIT: '' })
    expect(env.SMTP_URL).toBeUndefined()
    expect(env.SENTRY_DSN).toBeUndefined()
    expect(env.SMS_SENDER).toBeUndefined()
    expect(env.PUBLIC_RATE_LIMIT).toBe(60)
  })

  it('refuse la production sans BETTER_AUTH_SECRET', () => {
    expect(() => loadEnv({ NODE_ENV: 'production' })).toThrow(/BETTER_AUTH_SECRET/)
    expect(loadEnv({ NODE_ENV: 'production', BETTER_AUTH_SECRET: 'x'.repeat(32) }).NODE_ENV).toBe(
      'production',
    )
  })
})
