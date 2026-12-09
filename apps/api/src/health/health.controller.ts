import { Controller, Get } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { z } from 'zod'
import { ZodResponse } from '../common/zod'

const healthSchema = z.object({ status: z.literal('ok') })

/** Sonde de disponibilité (conteneur, Uptime Kuma). La vérification de la base arrive avec Prisma (PJA-12). */
@ApiTags('health')
@Controller('health')
export class HealthController {
  @Get()
  @ZodResponse(healthSchema)
  check() {
    return { status: 'ok' as const }
  }
}
