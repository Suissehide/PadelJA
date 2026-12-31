import { Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import {
  type AcceptInvitationInput,
  acceptInvitationSchema,
  clubSchema,
  invitationPreviewSchema,
  inviteRefereeSchema,
  previewInvitationSchema,
  refereesViewSchema,
} from '@padelja/shared'
import type { z } from 'zod'
import { CurrentUser, TournamentRoles } from '../auth/auth.decorators'
import type { AuthUser } from '../auth/auth.types'
import { ZodBody, ZodResponse } from '../common/zod'
import { ClubsService } from './clubs.service'

@ApiTags('clubs')
@Controller('invitations')
export class InvitationsController {
  constructor(private readonly clubs: ClubsService) {}

  /** Accepte l'invitation reçue par e-mail (connecté avec l'adresse invitée). */
  @Post('accept')
  @ZodResponse(clubSchema, 201)
  accept(
    @CurrentUser() user: AuthUser,
    @ZodBody(acceptInvitationSchema) body: AcceptInvitationInput,
  ) {
    return this.clubs.accept(user, body)
  }

  /** Ce que propose l'invitation, sans l'accepter (POST : le jeton ne passe pas dans l'adresse). */
  @Post('preview')
  @HttpCode(200)
  @ZodResponse(invitationPreviewSchema)
  preview(
    @CurrentUser() user: AuthUser,
    @ZodBody(previewInvitationSchema) body: z.infer<typeof previewInvitationSchema>,
  ) {
    return this.clubs.previewInvitation(user, body.token)
  }
}

/** Arbitres du tournoi : le JAP principal invite et retire ses adjoints (PJA-42). */
@ApiTags('tournaments')
@Controller('tournaments/:tournamentId/referees')
export class RefereesController {
  constructor(private readonly clubs: ClubsService) {}

  @Get()
  @TournamentRoles('ASSISTANT')
  @ZodResponse(refereesViewSchema)
  list(@Param('tournamentId') tournamentId: string) {
    return this.clubs.referees(tournamentId)
  }

  @Post()
  @TournamentRoles('JAP')
  @ZodResponse(refereesViewSchema, 201)
  invite(
    @Param('tournamentId') tournamentId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(inviteRefereeSchema) body: z.infer<typeof inviteRefereeSchema>,
  ) {
    return this.clubs.inviteReferee(tournamentId, user, body.email)
  }

  @Delete('invitations/:invitationId')
  @TournamentRoles('JAP')
  @ZodResponse(refereesViewSchema)
  revoke(@Param('tournamentId') tournamentId: string, @Param('invitationId') invitationId: string) {
    return this.clubs.revokeRefereeInvitation(tournamentId, invitationId)
  }

  @Delete(':userId')
  @TournamentRoles('JAP')
  @ZodResponse(refereesViewSchema)
  remove(
    @Param('tournamentId') tournamentId: string,
    @Param('userId') userId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.clubs.removeReferee(tournamentId, user, userId)
  }
}
