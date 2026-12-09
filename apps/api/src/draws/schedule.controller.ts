import { Controller, Get, Param, Put } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { courtClosuresSchema, saveScheduleSchema, scheduleViewSchema } from '@padelja/shared'
import type { z } from 'zod'
import { CurrentUser, TournamentRoles } from '../auth/auth.decorators'
import type { AuthUser } from '../auth/auth.types'
import { ZodBody, ZodResponse } from '../common/zod'
import { ScheduleService } from './schedule.service'

@ApiTags('draws')
@Controller('tournaments/:tournamentId/schedule')
export class ScheduleController {
  constructor(private readonly schedule: ScheduleService) {}

  /** Matchs de toutes les épreuves, pistes et horaires : le planning se calcule dans l'app. */
  @Get()
  @TournamentRoles('ASSISTANT')
  @ZodResponse(scheduleViewSchema)
  get(@Param('tournamentId') tournamentId: string) {
    return this.schedule.view(tournamentId)
  }

  /** Indisponibilités des pistes préparées avant le tournoi (PJA-119). */
  @Put('court-closures')
  @TournamentRoles('JAP')
  @ZodResponse(scheduleViewSchema)
  setClosures(
    @Param('tournamentId') tournamentId: string,
    @ZodBody(courtClosuresSchema) body: z.infer<typeof courtClosuresSchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.schedule.setClosures(tournamentId, user.id, body.closures)
  }

  /** Enregistre créneaux, pistes et verrous. */
  @Put()
  @TournamentRoles('JAP')
  @ZodResponse(scheduleViewSchema)
  save(
    @Param('tournamentId') tournamentId: string,
    @ZodBody(saveScheduleSchema) body: z.infer<typeof saveScheduleSchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.schedule.save(tournamentId, user.id, body.slots, body.reason)
  }
}
