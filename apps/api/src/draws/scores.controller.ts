import { Controller, Get, Param, Post, UseGuards } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { Throttle, ThrottlerGuard } from '@nestjs/throttler'
import {
  pendingScoresSchema,
  playerScoreViewSchema,
  proposeScoreResultSchema,
  proposeScoreSchema,
  scoreSheetsSchema,
} from '@padelja/shared'
import type { z } from 'zod'
import { Public, TournamentRoles } from '../auth/auth.decorators'
import { ZodBody, ZodResponse } from '../common/zod'
import { ScoresService } from './scores.service'

@ApiTags('draws')
@Controller('tournaments/:tournamentId')
@TournamentRoles('ASSISTANT')
export class ScoresController {
  constructor(private readonly scores: ScoresService) {}

  /** Feuilles de match avec QR, pour l'impression (PJA-62). */
  @Get('events/:eventId/score-sheets')
  @ZodResponse(scoreSheetsSchema)
  sheets(@Param('tournamentId') tournamentId: string, @Param('eventId') eventId: string) {
    return this.scores.sheets(tournamentId, eventId)
  }

  /** Scores saisis par les joueurs, à confirmer par le JAP (désaccords en tête). */
  @Get('score-proposals')
  @ZodResponse(pendingScoresSchema)
  pending(@Param('tournamentId') tournamentId: string) {
    return this.scores.pending(tournamentId)
  }
}

/** Page ouverte en scannant le QR du match, sans compte. */
@ApiTags('public')
@Public()
@UseGuards(ThrottlerGuard)
@Controller('public/scores/:token')
export class PlayerScoresController {
  constructor(private readonly scores: ScoresService) {}

  @Get()
  @ZodResponse(playerScoreViewSchema)
  read(@Param('token') token: string) {
    return this.scores.read(token)
  }

  @Post()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ZodResponse(proposeScoreResultSchema, 201)
  propose(
    @Param('token') token: string,
    @ZodBody(proposeScoreSchema) body: z.infer<typeof proposeScoreSchema>,
  ) {
    return this.scores.propose(token, body.side, body.score)
  }
}
