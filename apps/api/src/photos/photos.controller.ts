import {
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  StreamableFile,
  UseGuards,
} from '@nestjs/common'
import { ApiProduces, ApiTags } from '@nestjs/swagger'
import { Throttle, ThrottlerGuard } from '@nestjs/throttler'
import { photoInputSchema, photoListSchema, photoSchema } from '@padelja/shared'
import type { z } from 'zod'
import { CurrentUser, Public, TournamentRoles } from '../auth/auth.decorators'
import type { AuthUser } from '../auth/auth.types'
import { ZodBody, ZodResponse } from '../common/zod'
import { PhotosService } from './photos.service'

/** Photos du tournoi, côté équipe (PJA-100). */
@ApiTags('photos')
@Controller('tournaments/:tournamentId/photos')
export class PhotosController {
  constructor(private readonly photos: PhotosService) {}

  @Get()
  @TournamentRoles('ASSISTANT')
  @ZodResponse(photoListSchema)
  list(@Param('tournamentId') tournamentId: string) {
    return this.photos.list(tournamentId)
  }

  @Post()
  @TournamentRoles('ASSISTANT')
  @ZodResponse(photoSchema, 201)
  add(
    @Param('tournamentId') tournamentId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(photoInputSchema) body: z.infer<typeof photoInputSchema>,
  ) {
    return this.photos.add(tournamentId, user.id, body)
  }

  @Delete(':id')
  @HttpCode(204)
  @TournamentRoles('ASSISTANT')
  remove(@Param('tournamentId') tournamentId: string, @Param('id') id: string) {
    return this.photos.remove(tournamentId, id)
  }

  @Post(':id/restore')
  @TournamentRoles('ASSISTANT')
  @ZodResponse(photoListSchema, 201)
  restore(@Param('tournamentId') tournamentId: string, @Param('id') id: string) {
    return this.photos.restore(tournamentId, id)
  }
}

/** Galerie publique et retrait à la demande d'un joueur. */
@ApiTags('public')
@Public()
@UseGuards(ThrottlerGuard)
@Controller('public')
export class PublicPhotosController {
  constructor(private readonly photos: PhotosService) {}

  @Get('tournaments/:code/photos')
  @ZodResponse(photoListSchema)
  list(@Param('code') code: string) {
    return this.photos.publicList(code)
  }

  @Get('photos/:id.jpg')
  @Header('Content-Type', 'image/jpeg')
  @Header('Cache-Control', 'public, max-age=60')
  @ApiProduces('image/jpeg')
  async image(@Param('id') id: string) {
    return new StreamableFile(await this.photos.image(id))
  }

  @Post('photos/:id/removal')
  @HttpCode(204)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  requestRemoval(@Param('id') id: string) {
    return this.photos.requestRemoval(id)
  }
}
