import { Controller, Delete, Get, Param, Post, Put, UseGuards } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { ThrottlerGuard } from '@nestjs/throttler'
import {
  circuitInputSchema,
  circuitListSchema,
  circuitSchema,
  circuitStageInputSchema,
} from '@padelja/shared'
import type { z } from 'zod'
import { ClubRoles, Public } from '../auth/auth.decorators'
import { ZodBody, ZodResponse } from '../common/zod'
import { CircuitsService } from './circuits.service'

/** Circuits du club organisateur (PJA-98). */
@ApiTags('circuits')
@Controller('clubs/:clubId/circuits')
export class CircuitsController {
  constructor(private readonly circuits: CircuitsService) {}

  @Get()
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(circuitListSchema)
  list(@Param('clubId') clubId: string) {
    return this.circuits.list(clubId)
  }

  @Post()
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(circuitSchema, 201)
  create(
    @Param('clubId') clubId: string,
    @ZodBody(circuitInputSchema) body: z.infer<typeof circuitInputSchema>,
  ) {
    return this.circuits.create(clubId, body)
  }

  @Get(':id')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(circuitSchema)
  read(@Param('clubId') clubId: string, @Param('id') id: string) {
    return this.circuits.read(clubId, id)
  }

  @Put(':id')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(circuitSchema)
  update(
    @Param('clubId') clubId: string,
    @Param('id') id: string,
    @ZodBody(circuitInputSchema) body: z.infer<typeof circuitInputSchema>,
  ) {
    return this.circuits.update(clubId, id, body)
  }

  /** Ajoute une étape par le code du tournoi (tournoi de n'importe quel club). */
  @Post(':id/stages')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(circuitSchema, 201)
  addStage(
    @Param('clubId') clubId: string,
    @Param('id') id: string,
    @ZodBody(circuitStageInputSchema) body: z.infer<typeof circuitStageInputSchema>,
  ) {
    return this.circuits.addStage(clubId, id, body.code)
  }

  @Delete(':id/stages/:tournamentId')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(circuitSchema)
  removeStage(
    @Param('clubId') clubId: string,
    @Param('id') id: string,
    @Param('tournamentId') tournamentId: string,
  ) {
    return this.circuits.removeStage(clubId, id, tournamentId)
  }
}

/** Page publique du circuit : calendrier des étapes et classement. */
@ApiTags('public')
@Public()
@UseGuards(ThrottlerGuard)
@Controller('public/circuits')
export class PublicCircuitsController {
  constructor(private readonly circuits: CircuitsService) {}

  @Get(':code')
  @ZodResponse(circuitSchema)
  read(@Param('code') code: string) {
    return this.circuits.publicRead(code)
  }
}
