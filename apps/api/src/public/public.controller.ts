import { Controller, Get, Param, UseGuards } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { ThrottlerGuard } from '@nestjs/throttler'
import { publicTournamentSchema, tournamentCodeSchema } from '@padelja/shared'
import { Public } from '../auth/auth.decorators'
import { ZodResponse, ZodValidationPipe } from '../common/zod'
import { TournamentsService } from '../tournaments/tournaments.service'

/** Lecture seule, sans compte, limitée en débit par IP (PUBLIC_RATE_LIMIT par minute). */
@ApiTags('public')
@Public()
@UseGuards(ThrottlerGuard)
@Controller('public')
export class PublicController {
  constructor(private readonly tournaments: TournamentsService) {}

  @Get('tournaments/:code')
  @ZodResponse(publicTournamentSchema)
  tournament(@Param('code', new ZodValidationPipe(tournamentCodeSchema)) code: string) {
    return this.tournaments.getPublic(code)
  }
}
