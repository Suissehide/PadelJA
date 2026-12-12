import { Controller, Get, NotFoundException, Param, Put } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { eventRatesResultSchema, eventRatesSchema } from '@padelja/shared'
import type { z } from 'zod'
import { CurrentUser, TournamentRoles } from '../auth/auth.decorators'
import type { AuthUser } from '../auth/auth.types'
import { ZodBody, ZodResponse } from '../common/zod'
import { PrismaService } from '../prisma/prisma.service'
import { RegistrationsService } from './registrations.service'
import { SharesService } from './shares.service'

/** Tarifs réduits d'une épreuve, par joueur (le plein tarif est le prix de l'épreuve). */
@ApiTags('registrations')
@Controller('tournaments/:tournamentId/events/:eventId/rates')
export class RatesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly shares: SharesService,
    private readonly registrations: RegistrationsService,
  ) {}

  @Get()
  @TournamentRoles('ASSISTANT')
  @ZodResponse(eventRatesResultSchema)
  async list(@Param('tournamentId') tournamentId: string, @Param('eventId') eventId: string) {
    await this.assertEvent(tournamentId, eventId)
    return this.shares.rates(eventId)
  }

  /** Remplace les tarifs réduits ; les parts pas encore réglées sont recalculées. */
  @Put()
  @TournamentRoles('JAP')
  @ZodResponse(eventRatesResultSchema)
  async set(
    @Param('tournamentId') tournamentId: string,
    @Param('eventId') eventId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(eventRatesSchema) body: z.infer<typeof eventRatesSchema>,
  ) {
    await this.assertEvent(tournamentId, eventId)
    const rates = await this.shares.setRates(eventId, body.rates)
    await this.registrations.log(tournamentId, user.id, 'event.rates', {
      eventId,
      rates: rates.map((r) => `${r.label} ${r.priceCents}`),
    })
    return rates
  }

  private async assertEvent(tournamentId: string, eventId: string) {
    if (!(await this.prisma.event.count({ where: { id: eventId, tournamentId } })))
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Épreuve introuvable' })
  }
}
