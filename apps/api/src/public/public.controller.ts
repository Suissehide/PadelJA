import { Controller, Get, Param, UseGuards } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { ThrottlerGuard } from '@nestjs/throttler'
import {
  publicConvocationSchema,
  publicTournamentSchema,
  tournamentCodeSchema,
} from '@padelja/shared'
import { Public } from '../auth/auth.decorators'
import { ZodResponse, ZodValidationPipe } from '../common/zod'
import { ConvocationsService } from '../draws/convocations.service'
import { TournamentsService } from '../tournaments/tournaments.service'

/** Lecture seule, sans compte, limitée en débit par IP (PUBLIC_RATE_LIMIT par minute). */
@ApiTags('public')
@Public()
@UseGuards(ThrottlerGuard)
@Controller('public')
export class PublicController {
  constructor(
    private readonly tournaments: TournamentsService,
    private readonly convocations: ConvocationsService,
  ) {}

  @Get('tournaments/:code')
  @ZodResponse(publicTournamentSchema)
  tournament(@Param('code', new ZodValidationPipe(tournamentCodeSchema)) code: string) {
    return this.tournaments.getPublic(code)
  }

  /** Lien de convocation ouvert par un joueur : accusé de lecture. */
  @Get('convocations/:id')
  @ZodResponse(publicConvocationSchema)
  convocation(@Param('id') id: string) {
    return this.convocations.read(id)
  }
}
