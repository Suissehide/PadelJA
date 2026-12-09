import { describe, expect, it } from 'vitest'
import { createApiClient } from './index'

describe('createApiClient', () => {
  it('appelle la bonne URL', async () => {
    const calls: string[] = []
    const api = createApiClient('http://api.test')
    const { data } = await api.GET('/health', {
      fetch: async (req: Request) => {
        calls.push(req.url)
        return Response.json({ status: 'ok' })
      },
    })
    expect(calls).toEqual(['http://api.test/health'])
    expect(data).toEqual({ status: 'ok' })
  })
})
