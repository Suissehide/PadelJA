import {
  Controller,
  ForbiddenException,
  Get,
  Header,
  Headers,
  Param,
  UseGuards,
} from '@nestjs/common'
import { ApiHeader, ApiTags } from '@nestjs/swagger'
import { Throttle, ThrottlerGuard } from '@nestjs/throttler'
import { publicClubSchema, publicLiveSchema } from '@padelja/shared'
import { Public } from '../auth/auth.decorators'
import { ClubStatsService } from '../clubs/club-stats.service'
import { ZodResponse } from '../common/zod'
import { PrismaService } from '../prisma/prisma.service'
import { PublicService } from './public.service'

/**
 * API publique en lecture (PJA-73, Club Pro) : tournois du club et résultats en direct, pour son site.
 * Clé du club dans l'en-tête `x-api-key` ; mêmes données que la page publique (mineurs masqués, PJA-52).
 */
@ApiTags('api-v1')
@ApiHeader({
  name: 'x-api-key',
  required: true,
  description: 'Clé du club (espace club › Widget et API)',
})
@Public()
@UseGuards(ThrottlerGuard)
@Throttle({ default: { limit: 120, ttl: 60_000 } })
@Controller('api/v1')
export class ApiV1Controller {
  constructor(
    private readonly clubs: ClubStatsService,
    private readonly live: PublicService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('tournaments')
  @Header('Cache-Control', 'public, max-age=60')
  @ZodResponse(publicClubSchema)
  async tournaments(@Headers('x-api-key') key?: string) {
    return this.clubs.publicPage(await this.clubs.clubOfKey(key))
  }

  /** Tableaux, poules, horaires et scores d'un tournoi du club. */
  @Get('tournaments/:code')
  @Header('Cache-Control', 'public, max-age=5')
  @ZodResponse(publicLiveSchema)
  async tournament(@Param('code') code: string, @Headers('x-api-key') key?: string) {
    const clubId = await this.clubs.clubOfKey(key)
    const t = await this.prisma.tournament.findUnique({ where: { code: code.toUpperCase() } })
    if (t?.clubId !== clubId)
      throw new ForbiddenException({ code: 'OTHER_CLUB', message: 'Tournoi d’un autre club' })
    return this.live.view(code.toUpperCase())
  }
}
