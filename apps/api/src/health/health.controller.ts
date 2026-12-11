import { Controller, Get, ServiceUnavailableException } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { z } from 'zod'
import { Public } from '../auth/auth.decorators'
import { ZodResponse } from '../common/zod'
import { JobsService } from '../jobs/jobs.service'
import { PrismaService } from '../prisma/prisma.service'

const healthSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  database: z.literal('up'),
  jobs: z.union([
    z.object({ status: z.literal('up'), ready: z.number(), failed: z.number() }),
    z.object({ status: z.literal('down') }),
  ]),
})

/**
 * Sonde de disponibilité (conteneur, Uptime Kuma) : 503 si la base ne répond pas.
 * File de tâches en panne : `degraded` (200), pour alerter sans faire redémarrer le conteneur.
 * Servie sur /health et sur la racine /.
 */
@ApiTags('health')
@Public()
@Controller()
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: JobsService,
  ) {}

  @Get(['', 'health'])
  @ZodResponse(healthSchema)
  async check() {
    try {
      await this.prisma.$queryRaw`SELECT 1`
    } catch {
      throw new ServiceUnavailableException({ code: 'DATABASE_DOWN', message: 'Base injoignable' })
    }
    const jobs = await this.jobs.stats().then(
      (s) => ({ status: 'up' as const, ...s }),
      () => ({ status: 'down' as const }),
    )
    return {
      status: jobs.status === 'up' ? ('ok' as const) : ('degraded' as const),
      database: 'up' as const,
      jobs,
    }
  }
}
