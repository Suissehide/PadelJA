import { ServiceUnavailableException } from '@nestjs/common'
import { describe, expect, it } from 'vitest'
import type { JobsService } from '../jobs/jobs.service'
import type { PrismaService } from '../prisma/prisma.service'
import { HealthController } from './health.controller'

const controller = (db: boolean, jobs = true) =>
  new HealthController(
    {
      $queryRaw: () => (db ? Promise.resolve([]) : Promise.reject(new Error('db'))),
    } as never as PrismaService,
    {
      stats: () =>
        jobs ? Promise.resolve({ ready: 2, failed: 1 }) : Promise.reject(new Error('boss')),
    } as never as JobsService,
  )

describe('GET /health', () => {
  it('base et file joignables : ok', async () => {
    expect(await controller(true).check()).toEqual({
      status: 'ok',
      database: 'up',
      jobs: { status: 'up', ready: 2, failed: 1 },
    })
  })
  it('file de tâches en panne : degraded, sans 503', async () => {
    expect(await controller(true, false).check()).toMatchObject({
      status: 'degraded',
      jobs: { status: 'down' },
    })
  })
  it('base injoignable : 503', async () => {
    await expect(controller(false).check()).rejects.toBeInstanceOf(ServiceUnavailableException)
  })
})
