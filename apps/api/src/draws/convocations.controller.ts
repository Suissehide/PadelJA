import { Controller, Get, Param, Post, Put } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import {
  checkInSchema,
  convocationsSchema,
  convocationUpdateSchema,
  matchCallSettingsInputSchema,
  matchCallSettingsSchema,
  sendConvocationsSchema,
  sentConvocationsSchema,
  smsSettingsSchema,
} from '@padelja/shared'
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
    if (body.sendAt && new Date(body.sendAt) > new Date() && body.channel !== 'WHATSAPP')
      return this.convocations.sendLater(
        tournamentId,
        user.id,
        body.teamIds,
        body.sendAt,
        body.channel,
      )
    return this.convocations.send(tournamentId, user.id, body.teamIds, body.channel)
  }

  /** Statut, moyen et commentaire posés par le JAP (PJA-120). */
  @Put('teams/:teamId')
  @TournamentRoles('ASSISTANT')
  @ZodResponse(convocationsSchema)
  update(
    @Param('tournamentId') tournamentId: string,
    @Param('teamId') teamId: string,
    @ZodBody(convocationUpdateSchema) body: z.infer<typeof convocationUpdateSchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.convocations.update(tournamentId, user.id, teamId, body)
  }

  /** Appel des matchs par SMS au lancement sur une piste (décompté des crédits du club). */
  @Put('sms')
  @TournamentRoles('JAP')
  @ZodResponse(convocationsSchema)
  setSms(
    @Param('tournamentId') tournamentId: string,
    @ZodBody(smsSettingsSchema) body: z.infer<typeof smsSettingsSchema>,
  ) {
    return this.convocations.setSms(tournamentId, body.matchCalls)
  }

  /** Pointage à l'accueil : présente ou non pour son prochain match. */
  @Post('check-in')
  @TournamentRoles('ASSISTANT')
  @ZodResponse(convocationsSchema)
  checkIn(
    @Param('tournamentId') tournamentId: string,
    @ZodBody(checkInSchema) body: z.infer<typeof checkInSchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.convocations.checkIn(tournamentId, user.id, body.teamId, body.present)
  }
}

/** Appel des matchs (lancement sur une piste, rappel) : notification aux joueurs qui suivent leur paire, SMS, ou les deux. */
@ApiTags('convocations')
@Controller('tournaments/:tournamentId/match-calls')
export class MatchCallsController {
  constructor(private readonly convocations: ConvocationsService) {}

  @Get()
  @TournamentRoles('ASSISTANT')
  @ZodResponse(matchCallSettingsSchema)
  get(@Param('tournamentId') tournamentId: string) {
    return this.convocations.matchCalls(tournamentId)
  }

  @Put()
  @TournamentRoles('JAP')
  @ZodResponse(matchCallSettingsSchema)
  set(
    @Param('tournamentId') tournamentId: string,
    @ZodBody(matchCallSettingsInputSchema) body: z.infer<typeof matchCallSettingsInputSchema>,
  ) {
    return this.convocations.setMatchCalls(tournamentId, body)
  }
}
