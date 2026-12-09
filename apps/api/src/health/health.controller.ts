import { Controller, Get, ServiceUnavailableException } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { z } from 'zod'
import { Public } from '../auth/auth.decorators'
import { ZodResponse } from '../common/zod'
import { PrismaService } from '../prisma/prisma.service'

const healthSchema = z.object({ status: z.literal('ok'), database: z.literal('up') })

/** Sonde de disponibilité (conteneur, Uptime Kuma) : 503 si la base ne répond pas. La file pg-boss s'ajoutera avec PJA-48. */
@ApiTags('health')
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ZodResponse(healthSchema)
  async check() {
    try {
      await this.prisma.$queryRaw`SELECT 1`
    } catch {
      throw new ServiceUnavailableException({ code: 'DATABASE_DOWN', message: 'Base injoignable' })
    }
    return { status: 'ok' as const, database: 'up' as const }
  }
}
