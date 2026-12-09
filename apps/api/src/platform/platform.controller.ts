import { Controller, Get, Param, Patch, Post, Put, Query } from '@nestjs/common'
import { ApiQuery, ApiTags } from '@nestjs/swagger'
import {
  auditEntrySchema,
  impersonationSchema,
  mojaTemplateSchema,
  platformClubSchema,
  platformClubUpdateSchema,
  platformSearchSchema,
  rulesStatusSchema,
  rulesVersionSchema,
} from '@padelja/shared'
import { z } from 'zod'
import { CurrentUser, PlatformOnly, Public } from '../auth/auth.decorators'
import type { AuthUser } from '../auth/auth.types'
import { ZodBody, ZodResponse } from '../common/zod'
import { PlatformService } from './platform.service'

/** Back-office plateforme (PJA-78) : équipe Padel JA uniquement, toute modification journalisée. */
@ApiTags('platform')
@PlatformOnly()
@Controller('platform')
export class PlatformController {
  constructor(private readonly platform: PlatformService) {}

  @Get('search')
  @ApiQuery({ name: 'q', required: true })
  @ZodResponse(platformSearchSchema)
  search(@Query('q') q = '') {
    return this.platform.search(q)
  }

  @Get('clubs/:id')
  @ZodResponse(platformClubSchema)
  club(@Param('id') id: string) {
    return this.platform.club(id)
  }

  @Patch('clubs/:id')
  @ZodResponse(platformClubSchema)
  update(
    @Param('id') id: string,
    @ZodBody(platformClubUpdateSchema) body: z.infer<typeof platformClubUpdateSchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.platform.setPro(user.id, id, body.pro)
  }

  /** Ouvre une session de support « en tant que » : l'app envoie ensuite l'en-tête x-impersonate. */
  @Post('impersonate/:userId')
  @ZodResponse(impersonationSchema, 201)
  impersonate(@Param('userId') userId: string, @CurrentUser() user: AuthUser) {
    return this.platform.impersonate(user.id, userId)
  }

  @Get('moja-templates')
  @ZodResponse(z.array(mojaTemplateSchema))
  templates() {
    return this.platform.templates()
  }

  @Put('moja-templates')
  @ZodResponse(z.array(mojaTemplateSchema))
  saveTemplate(
    @ZodBody(mojaTemplateSchema) body: z.infer<typeof mojaTemplateSchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.platform.saveTemplate(user.id, body)
  }

  @Put('rules')
  @ZodResponse(rulesStatusSchema)
  saveRules(
    @ZodBody(rulesVersionSchema) body: z.infer<typeof rulesVersionSchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.platform.saveRules(user.id, body.version, body.rules, body.activatesOn)
  }

  @Get('audit')
  @ZodResponse(z.array(auditEntrySchema))
  audit() {
    return this.platform.auditLog()
  }
}

/** Gabarits MOJA et référentiels du back-office, lus par l'app (import, règles FFT). */
@ApiTags('platform')
@Controller('referential')
export class ReferentialController {
  constructor(private readonly platform: PlatformService) {}

  @Get('moja-templates')
  @ZodResponse(z.array(mojaTemplateSchema))
  templates() {
    return this.platform.templates(true)
  }

  @Get('rules')
  @Public()
  @ZodResponse(rulesStatusSchema)
  rules() {
    return this.platform.rules()
  }
}
