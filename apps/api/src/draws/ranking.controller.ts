import { Controller, Get, Param, Post } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { rankingExportSchema, tournamentRankingSchema } from '@padelja/shared'
import { CurrentUser, TournamentRoles } from '../auth/auth.decorators'
import type { AuthUser } from '../auth/auth.types'
import { ZodResponse } from '../common/zod'
import { RankingService } from './ranking.service'

@ApiTags('draws')
@Controller('tournaments/:tournamentId/ranking')
export class RankingController {
  constructor(private readonly ranking: RankingService) {}

  /** Classement final de chaque épreuve avec les points FFT et les contrôles bloquants. */
  @Get()
  @TournamentRoles('ASSISTANT')
  @ZodResponse(tournamentRankingSchema)
  get(@Param('tournamentId') tournamentId: string) {
    return this.ranking.ranking(tournamentId)
  }

  /** Fichier de classement à importer dans MOJA. */
  @Post('export')
  @TournamentRoles('JAP')
  @ZodResponse(rankingExportSchema, 201)
  export(@Param('tournamentId') tournamentId: string, @CurrentUser() user: AuthUser) {
    return this.ranking.export(tournamentId, user.id)
  }
}
