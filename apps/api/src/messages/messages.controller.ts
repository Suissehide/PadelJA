import { Controller, Delete, Get, Param, Post } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { messagesViewSchema, type SendMessage, sendMessageSchema } from '@padelja/shared'
import { CurrentUser, TournamentRoles } from '../auth/auth.decorators'
import type { AuthUser } from '../auth/auth.types'
import { ZodBody, ZodResponse } from '../common/zod'
import { MessagesService } from './messages.service'

/** Prévenir les joueurs (PJA-124) : retard, pluie, changement de lieu ou texte libre. */
@ApiTags('messages')
@Controller('tournaments/:tournamentId/messages')
export class MessagesController {
  constructor(private readonly messages: MessagesService) {}

  @Get()
  @TournamentRoles('ASSISTANT')
  @ZodResponse(messagesViewSchema)
  view(@Param('tournamentId') tournamentId: string) {
    return this.messages.view(tournamentId)
  }

  @Post()
  @TournamentRoles('ASSISTANT')
  @ZodResponse(messagesViewSchema, 201)
  send(
    @Param('tournamentId') tournamentId: string,
    @ZodBody(sendMessageSchema) body: SendMessage,
    @CurrentUser() user: AuthUser,
  ) {
    return this.messages.send(tournamentId, user.id, body)
  }

  /** Retire le bandeau de la page publique et de la TV. */
  @Delete(':messageId/banner')
  @TournamentRoles('ASSISTANT')
  @ZodResponse(messagesViewSchema)
  removeBanner(
    @Param('tournamentId') tournamentId: string,
    @Param('messageId') messageId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.messages.removeBanner(tournamentId, user.id, messageId)
  }
}
