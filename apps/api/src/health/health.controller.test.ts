import { ServiceUnavailableException } from '@nestjs/common'
import { describe, expect, it } from 'vitest'
import type { PrismaService } from '../prisma/prisma.service'
import { HealthController } from './health.controller'

const controller = (db: boolean) =>
  new HealthController({
    $queryRaw: () => (db ? Promise.resolve([]) : Promise.reject(new Error('db'))),
  } as never as PrismaService)

describe('GET /health', () => {
  it('base joignable : ok', async () => {
    expect(await controller(true).check()).toEqual({ status: 'ok', database: 'up' })
  })
  it('base injoignable : 503', async () => {
    await expect(controller(false).check()).rejects.toBeInstanceOf(ServiceUnavailableException)
  })
})
