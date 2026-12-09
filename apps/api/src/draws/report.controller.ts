import { Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { incidentInputSchema, jaExpensesSchema, jaReportSchema } from '@padelja/shared'
import type { z } from 'zod'
import { CurrentUser, TournamentRoles } from '../auth/auth.decorators'
import type { AuthUser } from '../auth/auth.types'
import { ZodBody, ZodResponse } from '../common/zod'
import { ReportService } from './report.service'

@ApiTags('draws')
@Controller('tournaments/:tournamentId')
export class ReportController {
  constructor(private readonly report: ReportService) {}

  /** Incident ou litige noté pendant le tournoi (horodaté, lié à un match ou une paire). */
  @Post('incidents')
  @HttpCode(204)
  @TournamentRoles('ASSISTANT')
  add(
    @Param('tournamentId') tournamentId: string,
    @ZodBody(incidentInputSchema) body: z.infer<typeof incidentInputSchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.report.addIncident(tournamentId, body, user.id)
  }

  @Delete('incidents/:id')
  @HttpCode(204)
  @TournamentRoles('JAP')
  remove(@Param('tournamentId') tournamentId: string, @Param('id') id: string) {
    return this.report.removeIncident(tournamentId, id)
  }

  /** Barème et quantités de la note de frais du JA. */
  @Put('ja-expenses')
  @HttpCode(204)
  @TournamentRoles('JAP')
  expenses(
    @Param('tournamentId') tournamentId: string,
    @ZodBody(jaExpensesSchema) body: z.infer<typeof jaExpensesSchema>,
  ) {
    return this.report.setExpenses(tournamentId, body)
  }

  /** Données du rapport du JA et de la note de frais, mises en page côté app (PDF). */
  @Get('ja-report')
  @TournamentRoles('JAP')
  @ZodResponse(jaReportSchema)
  get(@Param('tournamentId') tournamentId: string) {
    return this.report.report(tournamentId)
  }
}
