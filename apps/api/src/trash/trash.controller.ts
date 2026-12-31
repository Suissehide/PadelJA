import { Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import {
  deletedTournamentSchema,
  deleteTournamentSchema,
  restoreRequestSchema,
  tournamentDetailSchema,
  trashItemSchema,
  trashListSchema,
} from '@padelja/shared'
import { z } from 'zod'
import {
  AllowCancelled,
  AllowDeleted,
  ClubRoles,
  CurrentUser,
  TournamentRoles,
} from '../auth/auth.decorators'
import type { AuthUser } from '../auth/auth.types'
import { ZodBody, ZodResponse } from '../common/zod'
import { TrashService } from './trash.service'

@ApiTags('trash')
@Controller('clubs/:clubId/trash')
export class ClubTrashController {
  constructor(private readonly trash: TrashService) {}

  /** Corbeille du club : tournois supprimés depuis moins de 30 jours. */
  @Get()
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(trashListSchema)
  list(@Param('clubId') clubId: string) {
    return this.trash.list(clubId)
  }
}

@ApiTags('trash')
@Controller('tournaments/:tournamentId')
export class TournamentTrashController {
  constructor(private readonly trash: TrashService) {}

  /** Supprimer : paires désistées et remboursées, page « annulé » pour les joueurs. */
  @Post('trash')
  @TournamentRoles('JAP')
  @AllowCancelled()
  @ZodResponse(trashItemSchema, 201)
  remove(
    @Param('tournamentId') id: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(deleteTournamentSchema) body: z.infer<typeof deleteTournamentSchema>,
  ) {
    return this.trash.trash(id, user.id, body.reason)
  }

  @Get('deleted')
  @TournamentRoles('ASSISTANT')
  @AllowDeleted()
  @ZodResponse(deletedTournamentSchema)
  deleted(@Param('tournamentId') id: string, @CurrentUser() user: AuthUser) {
    return this.trash.deleted(id, user)
  }

  @Post('restore')
  @TournamentRoles('JAP')
  @AllowDeleted()
  @ZodResponse(tournamentDetailSchema, 201)
  restore(@Param('tournamentId') id: string, @CurrentUser() user: AuthUser) {
    return this.trash.restore(id, user.id)
  }

  @Post('restore-request')
  @TournamentRoles('ASSISTANT')
  @AllowDeleted()
  @ZodResponse(z.object({ sentTo: z.number().int() }), 201)
  requestRestore(
    @Param('tournamentId') id: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(restoreRequestSchema) body: z.infer<typeof restoreRequestSchema>,
  ) {
    return this.trash.requestRestore(id, user, body.message)
  }

  /** Effacement définitif, sans attendre les 30 jours. */
  @Delete('erase')
  @TournamentRoles('JAP')
  @AllowDeleted()
  @HttpCode(204)
  async erase(@Param('tournamentId') id: string) {
    await this.trash.erase(id)
  }
}
