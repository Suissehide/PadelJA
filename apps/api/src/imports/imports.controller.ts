import { Controller, Get, Param, Post } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import {
  type ImportRequest,
  importDiffSchema,
  importJobSchema,
  importRequestSchema,
  importResultSchema,
} from '@padelja/shared'
import { z } from 'zod'
import { CurrentUser, TournamentRoles } from '../auth/auth.decorators'
import type { AuthUser } from '../auth/auth.types'
import { ZodBody, ZodResponse } from '../common/zod'
import { ImportsService } from './imports.service'

@ApiTags('imports')
@Controller('tournaments/:tournamentId')
@TournamentRoles('ASSISTANT')
export class ImportsController {
  constructor(private readonly imports: ImportsService) {}

  /** Différences entre le fichier MOJA et l'épreuve, sans rien changer. */
  @Post('events/:eventId/imports/preview')
  @ZodResponse(importDiffSchema, 201)
  preview(
    @Param('tournamentId') tournamentId: string,
    @Param('eventId') eventId: string,
    @ZodBody(importRequestSchema) body: ImportRequest,
  ) {
    return this.imports.preview(tournamentId, eventId, body)
  }

  /** Applique tout le diff, ou les seules lignes acceptées ; les conflits ne sont jamais appliqués. */
  @Post('events/:eventId/imports')
  @ZodResponse(importResultSchema, 201)
  apply(
    @Param('tournamentId') tournamentId: string,
    @Param('eventId') eventId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(importRequestSchema) body: ImportRequest,
  ) {
    return this.imports.apply(tournamentId, eventId, user.id, body)
  }

  /** Historique des imports du tournoi. */
  @Get('imports')
  @ZodResponse(z.array(importJobSchema))
  jobs(@Param('tournamentId') tournamentId: string) {
    return this.imports.jobs(tournamentId)
  }
}
