import { Controller, Get, UseGuards } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { Throttle, ThrottlerGuard } from '@nestjs/throttler'
import { tenupFicheSchema, tenupLookupQuerySchema, tenupStatusSchema } from '@padelja/shared'
import { ZodQuery, ZodResponse } from '../common/zod'
import { TenupService } from './tenup.service'

/** Départ « Coller le lien Ten'Up » de la création de tournoi (PJA-85). */
@ApiTags('tenup')
@Controller('tenup')
export class TenupController {
  constructor(private readonly tenup: TenupService) {}

  /** Le départ n'est proposé que si le connecteur est activé (TENUP_CONNECTOR_ENABLED). */
  @Get('status')
  @ZodResponse(tenupStatusSchema)
  status() {
    return { enabled: this.tenup.enabled }
  }

  /** Lit la fiche collée par le JA : nom, dates, épreuves (aucune donnée de joueur). */
  @Get('tournament')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ZodResponse(tenupFicheSchema)
  lookup(@ZodQuery(tenupLookupQuerySchema) query: { url: string }) {
    return this.tenup.lookup(query.url)
  }
}
