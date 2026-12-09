import { Controller, Get, Param, Post } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { generatePoolsSchema, poolsViewSchema } from '@padelja/shared'
import type { z } from 'zod'
import { CurrentUser, TournamentRoles } from '../auth/auth.decorators'
import type { AuthUser } from '../auth/auth.types'
import { ZodBody, ZodResponse } from '../common/zod'
import { PoolsService } from './pools.service'

@ApiTags('draws')
@Controller('tournaments/:tournamentId/events/:eventId/pools')
export class PoolsController {
  constructor(private readonly pools: PoolsService) {}

  /** Poules depuis l'ordre d'entrée (1 tête de série par poule), avec l'ordre des matchs. */
  @Post()
  @TournamentRoles('JAP')
  @ZodResponse(poolsViewSchema, 201)
  generate(
    @Param('tournamentId') tournamentId: string,
    @Param('eventId') eventId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(generatePoolsSchema) body: z.infer<typeof generatePoolsSchema>,
  ) {
    return this.pools.generate(tournamentId, eventId, user.id, body.method, body.pools)
  }

  /** Poules, grille des matchs et classement FFT à jour. */
  @Get()
  @TournamentRoles('ASSISTANT')
  @ZodResponse(poolsViewSchema)
  view(@Param('tournamentId') tournamentId: string, @Param('eventId') eventId: string) {
    return this.pools.view(tournamentId, eventId)
  }
}
