import { Controller, Get, Param, Post, Put } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import {
  drawMoveLogSchema,
  drawMoveResultSchema,
  drawMoveSchema,
  drawUndoSchema,
  drawViewSchema,
  forfeitResultSchema,
  forfeitSchema,
  generateDrawSchema,
  matchEventSchema,
  matchOperationSchema,
  matchSchema,
  setMatchScoreSchema,
  startMatchSchema,
  walkoverSchema,
} from '@padelja/shared'
import { z } from 'zod'
import { CurrentUser, TournamentRoles } from '../auth/auth.decorators'
import type { AuthUser } from '../auth/auth.types'
import { ZodBody, ZodResponse } from '../common/zod'
import { BracketsService } from './brackets.service'
import { DrawMovesService } from './draw-moves.service'
import { MatchesService } from './matches.service'

@ApiTags('draws')
@Controller('tournaments/:tournamentId/events/:eventId/draw')
export class BracketsController {
  constructor(
    private readonly brackets: BracketsService,
    private readonly matches: MatchesService,
    private readonly moves: DrawMovesService,
  ) {}

  /** Placement manuel (PJA-88) : échange de deux places ou pose d'une paire non placée. */
  @Post('move')
  @TournamentRoles('JAP')
  @ZodResponse(drawMoveResultSchema, 201)
  move(
    @Param('tournamentId') tournamentId: string,
    @Param('eventId') eventId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(drawMoveSchema) body: z.infer<typeof drawMoveSchema>,
  ) {
    return this.moves.move(tournamentId, eventId, user.id, body)
  }

  /** Annule le dernier déplacement de l'épreuve. */
  @Post('undo')
  @TournamentRoles('JAP')
  @ZodResponse(drawMoveResultSchema, 201)
  undo(
    @Param('tournamentId') tournamentId: string,
    @Param('eventId') eventId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(drawUndoSchema) body: z.infer<typeof drawUndoSchema>,
  ) {
    return this.moves.undo(tournamentId, eventId, user.id, body.operationId)
  }

  /** Tableau et paires non placées, pour l'écran de placement. */
  @Get('placement')
  @TournamentRoles('ASSISTANT')
  @ZodResponse(drawMoveResultSchema)
  placement(@Param('tournamentId') tournamentId: string, @Param('eventId') eventId: string) {
    return this.moves.result(tournamentId, eventId)
  }

  /** Journal des déplacements de l'épreuve. */
  @Get('moves')
  @TournamentRoles('ASSISTANT')
  @ZodResponse(z.array(drawMoveLogSchema))
  history(@Param('tournamentId') tournamentId: string, @Param('eventId') eventId: string) {
    return this.moves.history(tournamentId, eventId)
  }

  /** Forfait d'une paire : W.O. sur tous ses matchs suivants, en poule et en cascade dans le tableau. */
  @Post('forfeit')
  @TournamentRoles('JAP')
  @ZodResponse(forfeitResultSchema, 201)
  forfeit(
    @Param('tournamentId') tournamentId: string,
    @Param('eventId') eventId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(forfeitSchema) body: z.infer<typeof forfeitSchema>,
  ) {
    return this.matches.forfeit(tournamentId, eventId, user.id, body)
  }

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

  /** Lancement sur une piste libre (file de lancement). */
  @Post('start')
  @ZodResponse(matchSchema, 201)
  start(
    @Param('tournamentId') tournamentId: string,
    @Param('matchId') matchId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(startMatchSchema) body: z.infer<typeof startMatchSchema>,
  ) {
    return this.matches.start(tournamentId, matchId, user.id, body)
  }

  /** W.O., abandon ou disqualification, avec motif (justifié ou non). */
  @Post('walkover')
  @ZodResponse(matchSchema, 201)
  walkover(
    @Param('tournamentId') tournamentId: string,
    @Param('matchId') matchId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(walkoverSchema) body: z.infer<typeof walkoverSchema>,
  ) {
    return this.matches.walkover(tournamentId, matchId, user.id, body)
  }

  /** Match non disputé : ne bloque pas la clôture, rang le moins favorable pour les deux paires. */
  @Post('not-played')
  @ZodResponse(matchSchema, 201)
  notPlayed(
    @Param('tournamentId') tournamentId: string,
    @Param('matchId') matchId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(matchOperationSchema) body: z.infer<typeof matchOperationSchema>,
  ) {
    return this.matches.notPlayed(tournamentId, matchId, user.id, body)
  }

  /** Annule le résultat ou le W.O. : le match redevient à jouer. */
  @Post('reset')
  @ZodResponse(matchSchema, 201)
  reset(
    @Param('tournamentId') tournamentId: string,
    @Param('matchId') matchId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(matchOperationSchema) body: z.infer<typeof matchOperationSchema>,
  ) {
    return this.matches.reset(tournamentId, matchId, user.id, body)
  }

  /** Journal du match : saisies et corrections, avant / après. */
  @Get('events')
  @ZodResponse(z.array(matchEventSchema))
  events(@Param('tournamentId') tournamentId: string, @Param('matchId') matchId: string) {
    return this.matches.events(tournamentId, matchId)
  }
}
