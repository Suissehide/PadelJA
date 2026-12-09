import { Controller, Get, Param, Post } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { convocationsSchema, sendConvocationsSchema, sentConvocationsSchema } from '@padelja/shared'
import type { z } from 'zod'
import { CurrentUser, TournamentRoles } from '../auth/auth.decorators'
import type { AuthUser } from '../auth/auth.types'
import { ZodBody, ZodResponse } from '../common/zod'
import { ConvocationsService } from './convocations.service'

@ApiTags('draws')
@Controller('tournaments/:tournamentId/convocations')
export class ConvocationsController {
  constructor(private readonly convocations: ConvocationsService) {}

  /** Chaque paire, son prochain match et l'état de sa convocation (à faire, envoyée, lue, à refaire). */
  @Get()
  @TournamentRoles('ASSISTANT')
  @ZodResponse(convocationsSchema)
  list(@Param('tournamentId') tournamentId: string) {
    return this.convocations.list(tournamentId)
  }

  @Post()
  @TournamentRoles('ASSISTANT')
  @ZodResponse(sentConvocationsSchema)
  send(
    @Param('tournamentId') tournamentId: string,
    @ZodBody(sendConvocationsSchema) body: z.infer<typeof sendConvocationsSchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.convocations.send(tournamentId, user.id, body.teamIds, body.channel)
  }
}
