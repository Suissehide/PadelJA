import { Controller, Get, Put, UseGuards } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { Throttle, ThrottlerGuard } from '@nestjs/throttler'
import {
  tenupConnectorSchema,
  tenupConnectorUpdateSchema,
  tenupFicheSchema,
  tenupLookupQuerySchema,
  tenupStatusSchema,
} from '@padelja/shared'
import type { z } from 'zod'
import { CurrentUser, PlatformOnly } from '../auth/auth.decorators'
import type { AuthUser } from '../auth/auth.types'
import { ZodBody, ZodQuery, ZodResponse } from '../common/zod'
import { TenupService } from './tenup.service'

/** Départ « Coller le lien Ten'Up » de la création de tournoi (PJA-85). */
@ApiTags('tenup')
@Controller('tenup')
export class TenupController {
  constructor(private readonly tenup: TenupService) {}

  /** Le départ n'est proposé que si le connecteur est configuré et n'est pas coupé (PJA-86). */
  @Get('status')
  @ZodResponse(tenupStatusSchema)
  async status() {
    return { enabled: await this.tenup.isActive() }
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

/** Supervision du connecteur au back-office plateforme (PJA-86) : état, coupure manuelle. */
@ApiTags('platform')
@PlatformOnly()
@Controller('platform/tenup')
export class TenupPlatformController {
  constructor(private readonly tenup: TenupService) {}

  @Get()
  @ZodResponse(tenupConnectorSchema)
  state() {
    return this.tenup.connector()
  }

  @Put()
  @ZodResponse(tenupConnectorSchema)
  update(
    @ZodBody(tenupConnectorUpdateSchema) body: z.infer<typeof tenupConnectorUpdateSchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tenup.setActive(user.id, body.active)
  }
}
