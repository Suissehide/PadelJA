import { Controller, Get, Param, Post, Put } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import {
  drawViewSchema,
  generateDrawSchema,
  matchEventSchema,
  matchSchema,
  setMatchScoreSchema,
} from '@padelja/shared'
import { z } from 'zod'
import { CurrentUser, TournamentRoles } from '../auth/auth.decorators'
import type { AuthUser } from '../auth/auth.types'
import { ZodBody, ZodResponse } from '../common/zod'
import { BracketsService } from './brackets.service'
import { MatchesService } from './matches.service'

@ApiTags('draws')
@Controller('tournaments/:tournamentId/events/:eventId/draw')
export class BracketsController {
  constructor(private readonly brackets: BracketsService) {}

  /** Tableau depuis l'ordre d'entrée et la graine de l'épreuve (TDL, TEE ou TMC). */
  @Post()
  @TournamentRoles('JAP')
  @ZodResponse(drawViewSchema, 201)
  generate(
    @Param('tournamentId') tournamentId: string,
    @Param('eventId') eventId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(generateDrawSchema) body: z.infer<typeof generateDrawSchema>,
  ) {
    return this.brackets.generate(tournamentId, eventId, user.id, body.format)
  }

  @Get()
  @TournamentRoles('ASSISTANT')
  @ZodResponse(drawViewSchema)
  view(@Param('tournamentId') tournamentId: string, @Param('eventId') eventId: string) {
    return this.brackets.view(tournamentId, eventId)
  }
}

@ApiTags('draws')
@Controller('tournaments/:tournamentId/matches/:matchId')
@TournamentRoles('ASSISTANT')
export class MatchesController {
  constructor(private readonly matches: MatchesService) {}

  /** Score final : contrôlé selon le format, journalisé, puis progression du tableau. */
  @Put('score')
  @ZodResponse(matchSchema)
  setScore(
    @Param('tournamentId') tournamentId: string,
    @Param('matchId') matchId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(setMatchScoreSchema) body: z.infer<typeof setMatchScoreSchema>,
  ) {
    return this.matches.setScore(tournamentId, matchId, user.id, body)
  }

  /** Journal du match : saisies et corrections, avant / après. */
  @Get('events')
  @ZodResponse(z.array(matchEventSchema))
  events(@Param('tournamentId') tournamentId: string, @Param('matchId') matchId: string) {
    return this.matches.events(tournamentId, matchId)
  }
}
