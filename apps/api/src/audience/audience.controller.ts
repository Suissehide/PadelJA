import {
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Redirect,
  Req,
  UseGuards,
} from '@nestjs/common'
import { ApiQuery, ApiTags } from '@nestjs/swagger'
import { Throttle, ThrottlerGuard } from '@nestjs/throttler'
import { audienceBeaconSchema, sponsorStatsSchema } from '@padelja/shared'
import type { Request } from 'express'
import type { z } from 'zod'
import { ClubRoles, Public } from '../auth/auth.decorators'
import { ZodBody, ZodResponse } from '../common/zod'
import { AudienceService } from './audience.service'

/** Signaux d'audience des pages en direct et de l'écran TV (PJA-106). */
@ApiTags('public')
@Public()
@UseGuards(ThrottlerGuard)
@Controller('public/tournaments/:code')
export class PublicAudienceController {
  constructor(private readonly audience: AudienceService) {}

  @Post('audience')
  @HttpCode(204)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  beacon(
    @Param('code') code: string,
    @Req() req: Request,
    @ZodBody(audienceBeaconSchema) body: z.infer<typeof audienceBeaconSchema>,
  ) {
    return this.audience.beacon(code, body, {
      ip: req.ip ?? '',
      agent: req.headers['user-agent'] ?? '',
    })
  }

  @Get('sponsors/:index/click')
  @Redirect()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async click(@Param('code') code: string, @Param('index', ParseIntPipe) index: number) {
    return { url: await this.audience.click(code, index), statusCode: 302 }
  }
}

/** Tableau d'audience des sponsors du club (Club Pro). */
@ApiTags('clubs')
@Controller('clubs/:clubId/sponsor-stats')
export class AudienceController {
  constructor(private readonly audience: AudienceService) {}

  @Get()
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(sponsorStatsSchema)
  @ApiQuery({ name: 'from' })
  @ApiQuery({ name: 'to' })
  stats(@Param('clubId') clubId: string, @Query('from') from: string, @Query('to') to: string) {
    const day = /^\d{4}-\d{2}-\d{2}$/
    const end = day.test(to ?? '') ? to : new Date().toISOString().slice(0, 10)
    const start = day.test(from ?? '')
      ? from
      : new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10)
    return this.audience.stats(clubId, start, end)
  }
}
