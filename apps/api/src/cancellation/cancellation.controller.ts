import { Controller, Get, Param, Post } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import {
  cancellationReportSchema,
  cancelResultSchema,
  cancelSchema,
  postponeResultSchema,
  postponeSchema,
} from '@padelja/shared'
import type { z } from 'zod'
import { AllowCancelled, CurrentUser, TournamentRoles } from '../auth/auth.decorators'
import type { AuthUser } from '../auth/auth.types'
import { ZodBody, ZodResponse } from '../common/zod'
import { CancellationService } from './cancellation.service'

@ApiTags('cancellation')
@Controller('tournaments/:tournamentId')
export class CancellationController {
  constructor(private readonly cancellation: CancellationService) {}

  /** Annule tout le tournoi : inscrits désistés, remboursés en ligne et prévenus. Sans retour. */
  @Post('cancel')
  @TournamentRoles('JAP')
  @ZodResponse(cancelResultSchema, 201)
  cancel(
    @Param('tournamentId') id: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(cancelSchema) body: z.infer<typeof cancelSchema>,
  ) {
    return this.cancellation.cancelTournament(id, user.id, body)
  }

  @Post('events/:eventId/cancel')
  @TournamentRoles('JAP')
  @ZodResponse(cancelResultSchema, 201)
  cancelEvent(
    @Param('tournamentId') id: string,
    @Param('eventId') eventId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(cancelSchema) body: z.infer<typeof cancelSchema>,
  ) {
    return this.cancellation.cancelEvent(id, eventId, user.id, body)
  }

  /** Nouvelle date : inscriptions et paiements gardés, chaque joueur confirme ou se désiste. */
  @Post('postpone')
  @TournamentRoles('JAP')
  @ZodResponse(postponeResultSchema, 201)
  postpone(
    @Param('tournamentId') id: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(postponeSchema) body: z.infer<typeof postponeSchema>,
  ) {
    return this.cancellation.postpone(id, user.id, body)
  }

  /** Bilan : remboursements, réponses au report, messages partis, argent sur place à rendre. */
  @Get('cancellation')
  @TournamentRoles('JAP')
  @ZodResponse(cancellationReportSchema)
  report(@Param('tournamentId') id: string) {
    return this.cancellation.report(id)
  }

  /** Relance les remboursements refusés par Stripe. */
  @Post('cancellation/retry')
  @TournamentRoles('JAP')
  @AllowCancelled()
  @ZodResponse(cancellationReportSchema, 201)
  retry(@Param('tournamentId') id: string, @CurrentUser() user: AuthUser) {
    return this.cancellation.retryRefunds(id, user.id)
  }
}
