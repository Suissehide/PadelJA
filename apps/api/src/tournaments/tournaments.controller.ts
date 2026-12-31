import { Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import {
  type CreateTournamentInput,
  changeStatusSchema,
  createTournamentSchema,
  type DuplicateTournamentInput,
  duplicateTournamentSchema,
  type EventInput,
  eventInputSchema,
  eventSchema,
  tournamentDetailSchema,
  tournamentLogSchema,
  tournamentSchema,
  type UpdateEventInput,
  type UpdateTournamentInput,
  updateEventSchema,
  updateTournamentSchema,
} from '@padelja/shared'
import { z } from 'zod'
import { AllowCancelled, ClubRoles, CurrentUser, TournamentRoles } from '../auth/auth.decorators'
import type { AuthUser } from '../auth/auth.types'
import { ZodBody, ZodResponse } from '../common/zod'
import { TournamentsService } from './tournaments.service'

/** Mes tournois (ceux que j'arbitre). */
@ApiTags('tournaments')
@Controller('tournaments')
export class MyTournamentsController {
  constructor(private readonly tournaments: TournamentsService) {}

  @Get()
  @ZodResponse(z.array(tournamentSchema))
  mine(@CurrentUser() user: AuthUser) {
    return this.tournaments.mine(user.id)
  }
}

/** Tournois d'un club : liste pour les membres, création par l'admin ou un JAP du club. */
@ApiTags('tournaments')
@Controller('clubs/:clubId/tournaments')
export class ClubTournamentsController {
  constructor(private readonly tournaments: TournamentsService) {}

  @Get()
  @ClubRoles('ADMIN', 'JAP', 'ASSISTANT')
  @ZodResponse(z.array(tournamentSchema))
  list(@Param('clubId') clubId: string) {
    return this.tournaments.ofClub(clubId)
  }

  @Post()
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(tournamentDetailSchema, 201)
  create(
    @Param('clubId') clubId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(createTournamentSchema) body: CreateTournamentInput,
  ) {
    return this.tournaments.create(clubId, user.id, body)
  }
}

@ApiTags('tournaments')
@Controller('tournaments/:tournamentId')
export class TournamentsController {
  constructor(private readonly tournaments: TournamentsService) {}

  /** Fiche du tournoi pour ses arbitres (JAP et adjoints) : épreuves et pistes comprises. */
  @Get()
  @TournamentRoles('ASSISTANT')
  @ZodResponse(tournamentDetailSchema)
  get(@Param('tournamentId') id: string) {
    return this.tournaments.get(id)
  }

  /** Modification réservée au JAP principal (et à l'admin du club), jusqu'à la fin du tournoi. */
  @Patch()
  @TournamentRoles('JAP')
  @ZodResponse(tournamentDetailSchema)
  update(
    @Param('tournamentId') id: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(updateTournamentSchema) body: UpdateTournamentInput,
  ) {
    return this.tournaments.update(id, user.id, body)
  }

  @Post('status')
  @TournamentRoles('JAP')
  @ZodResponse(tournamentDetailSchema, 201)
  status(
    @Param('tournamentId') id: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(changeStatusSchema) body: z.infer<typeof changeStatusSchema>,
  ) {
    return this.tournaments.changeStatus(id, user.id, body.status)
  }

  @Post('events')
  @TournamentRoles('JAP')
  @ZodResponse(eventSchema, 201)
  addEvent(
    @Param('tournamentId') id: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(eventInputSchema) body: EventInput,
  ) {
    return this.tournaments.addEvent(id, user.id, body)
  }

  @Patch('events/:eventId')
  @TournamentRoles('JAP')
  @ZodResponse(eventSchema)
  updateEvent(
    @Param('tournamentId') id: string,
    @Param('eventId') eventId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(updateEventSchema) body: UpdateEventInput,
  ) {
    return this.tournaments.updateEvent(id, eventId, user.id, body)
  }

  @Delete('events/:eventId')
  @TournamentRoles('JAP')
  @HttpCode(204)
  async deleteEvent(
    @Param('tournamentId') id: string,
    @Param('eventId') eventId: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.tournaments.deleteEvent(id, eventId, user.id)
  }

  /** Dupliquer (même format la semaine suivante) : le copieur devient JAP du nouveau tournoi. */
  @Post('duplicate')
  @AllowCancelled()
  @TournamentRoles('JAP')
  @ZodResponse(tournamentDetailSchema, 201)
  duplicate(
    @Param('tournamentId') id: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(duplicateTournamentSchema) body: DuplicateTournamentInput,
  ) {
    return this.tournaments.duplicate(id, user.id, body)
  }

  /** Journal du tournoi. */
  @Get('log')
  @TournamentRoles('ASSISTANT')
  @ZodResponse(z.array(tournamentLogSchema))
  log(@Param('tournamentId') id: string) {
    return this.tournaments.logs(id)
  }
}
