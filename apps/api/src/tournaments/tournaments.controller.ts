import { Controller, Get, Param, Patch } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import {
  tournamentSchema,
  type UpdateTournamentInput,
  updateTournamentSchema,
} from '@padelja/shared'
import { TournamentRoles } from '../auth/auth.decorators'
import { ZodBody, ZodResponse } from '../common/zod'
import { TournamentsService } from './tournaments.service'

@ApiTags('tournaments')
@Controller('tournaments/:tournamentId')
export class TournamentsController {
  constructor(private readonly tournaments: TournamentsService) {}

  /** Fiche du tournoi pour ses arbitres (JAP et adjoints). */
  @Get()
  @TournamentRoles('ASSISTANT')
  @ZodResponse(tournamentSchema)
  get(@Param('tournamentId') id: string) {
    return this.tournaments.get(id)
  }

  /** Modification réservée au JAP principal (et à l'admin du club). */
  @Patch()
  @TournamentRoles('JAP')
  @ZodResponse(tournamentSchema)
  update(
    @Param('tournamentId') id: string,
    @ZodBody(updateTournamentSchema) body: UpdateTournamentInput,
  ) {
    return this.tournaments.update(id, body)
  }
}
