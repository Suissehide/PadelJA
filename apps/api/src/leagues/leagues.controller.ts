import { Controller, Get, Param, Post, Put, Query, UseGuards } from '@nestjs/common'
import { ApiQuery, ApiTags } from '@nestjs/swagger'
import { ThrottlerGuard } from '@nestjs/throttler'
import {
  leagueDateSchema,
  leagueInputSchema,
  leagueListSchema,
  leagueMatchUpdateSchema,
  leagueResultOutcomeSchema,
  leagueResultSchema,
  leagueSchema,
  leagueStatusSchema,
  publicLeagueSchema,
} from '@padelja/shared'
import type { z } from 'zod'
import { ClubRoles, Public } from '../auth/auth.decorators'
import { ZodBody, ZodResponse } from '../common/zod'
import { LeaguesService } from './leagues.service'

@ApiTags('leagues')
@Controller('clubs/:clubId/leagues')
export class LeaguesController {
  constructor(private readonly leagues: LeaguesService) {}

  @Get()
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(leagueListSchema)
  list(@Param('clubId') clubId: string) {
    return this.leagues.list(clubId)
  }

  /** Crée la ligue et son calendrier toutes rondes (une rencontre par équipe et par semaine). */
  @Post()
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(leagueSchema, 201)
  create(
    @Param('clubId') clubId: string,
    @ZodBody(leagueInputSchema) body: z.infer<typeof leagueInputSchema>,
  ) {
    return this.leagues.create(clubId, body)
  }

  @Get(':id')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(leagueSchema)
  read(@Param('clubId') clubId: string, @Param('id') id: string) {
    return this.leagues.read(clubId, id)
  }

  @Put(':id/matches/:matchId')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(leagueSchema)
  setMatch(
    @Param('clubId') clubId: string,
    @Param('id') id: string,
    @Param('matchId') matchId: string,
    @ZodBody(leagueMatchUpdateSchema) body: z.infer<typeof leagueMatchUpdateSchema>,
  ) {
    return this.leagues.setMatch(clubId, id, matchId, body)
  }

  /** Report d'un match à une autre date (null : retour à la date de sa journée). */
  @Put(':id/matches/:matchId/date')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(leagueSchema)
  setDate(
    @Param('clubId') clubId: string,
    @Param('id') id: string,
    @Param('matchId') matchId: string,
    @ZodBody(leagueDateSchema) body: z.infer<typeof leagueDateSchema>,
  ) {
    return this.leagues.setDate(clubId, id, matchId, body.date)
  }

  /** Fin de saison manuelle, ou réouverture. */
  @Put(':id/status')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(leagueSchema)
  setStatus(
    @Param('clubId') clubId: string,
    @Param('id') id: string,
    @ZodBody(leagueStatusSchema) body: z.infer<typeof leagueStatusSchema>,
  ) {
    return this.leagues.setClosed(clubId, id, body.closed)
  }

  @Post(':id/teams/:teamId/withdraw')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(leagueSchema, 201)
  withdraw(
    @Param('clubId') clubId: string,
    @Param('id') id: string,
    @Param('teamId') teamId: string,
  ) {
    return this.leagues.withdraw(clubId, id, teamId)
  }
}

/** Page publique de la ligue et saisie des résultats par les équipes (lien personnel). */
@ApiTags('public')
@Public()
@UseGuards(ThrottlerGuard)
@Controller('public/leagues')
export class PublicLeaguesController {
  constructor(private readonly leagues: LeaguesService) {}

  @Get(':code')
  @ApiQuery({ name: 'equipe', required: false, description: 'Jeton du lien personnel de l’équipe' })
  @ZodResponse(publicLeagueSchema)
  read(@Param('code') code: string, @Query('equipe') token?: string) {
    return this.leagues.publicRead(code, token)
  }

  @Post(':code/results')
  @ZodResponse(leagueResultOutcomeSchema, 201)
  submit(
    @Param('code') code: string,
    @ZodBody(leagueResultSchema) body: z.infer<typeof leagueResultSchema>,
  ) {
    return this.leagues.submit(code, body.token, body.matchId, body.sets)
  }
}
