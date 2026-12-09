import { Controller, Get, Param, Post, Put, UseGuards } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { ThrottlerGuard } from '@nestjs/throttler'
import {
  animationInputSchema,
  animationListSchema,
  animationSchema,
  animationScoreSchema,
} from '@padelja/shared'
import type { z } from 'zod'
import { ClubRoles, Public } from '../auth/auth.decorators'
import { ZodBody, ZodResponse } from '../common/zod'
import { AnimationsService } from './animations.service'

@ApiTags('animations')
@Controller('clubs/:clubId/animations')
export class AnimationsController {
  constructor(private readonly animations: AnimationsService) {}

  @Get()
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(animationListSchema)
  list(@Param('clubId') clubId: string) {
    return this.animations.list(clubId)
  }

  @Post()
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(animationSchema, 201)
  create(
    @Param('clubId') clubId: string,
    @ZodBody(animationInputSchema) body: z.infer<typeof animationInputSchema>,
  ) {
    return this.animations.create(clubId, body)
  }

  @Get(':id')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(animationSchema)
  read(@Param('clubId') clubId: string, @Param('id') id: string) {
    return this.animations.read(clubId, id)
  }

  /** Génère le round suivant (appariements automatiques selon le format). */
  @Post(':id/rounds')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(animationSchema, 201)
  next(@Param('clubId') clubId: string, @Param('id') id: string) {
    return this.animations.next(clubId, id)
  }

  @Put(':id/score')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(animationSchema)
  score(
    @Param('clubId') clubId: string,
    @Param('id') id: string,
    @ZodBody(animationScoreSchema) body: z.infer<typeof animationScoreSchema>,
  ) {
    return this.animations.score(clubId, id, body)
  }

  @Post(':id/finish')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(animationSchema, 201)
  finish(@Param('clubId') clubId: string, @Param('id') id: string) {
    return this.animations.finish(clubId, id)
  }
}

/** Classement en direct d'une animation, sans compte (page publique et TV). */
@ApiTags('public')
@Public()
@UseGuards(ThrottlerGuard)
@Controller('public/animations')
export class PublicAnimationsController {
  constructor(private readonly animations: AnimationsService) {}

  @Get(':code')
  @ZodResponse(animationSchema)
  read(@Param('code') code: string) {
    return this.animations.publicView(code)
  }
}
