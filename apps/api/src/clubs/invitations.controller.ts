import { Controller, Post } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { acceptInvitationSchema, clubSchema } from '@padelja/shared'
import type { z } from 'zod'
import { CurrentUser } from '../auth/auth.decorators'
import type { AuthUser } from '../auth/auth.types'
import { ZodBody, ZodResponse } from '../common/zod'
import { ClubsService } from './clubs.service'

@ApiTags('clubs')
@Controller('invitations')
export class InvitationsController {
  constructor(private readonly clubs: ClubsService) {}

  /** Accepte l'invitation reçue par e-mail (connecté avec l'adresse invitée). */
  @Post('accept')
  @ZodResponse(clubSchema, 201)
  accept(
    @CurrentUser() user: AuthUser,
    @ZodBody(acceptInvitationSchema) body: z.infer<typeof acceptInvitationSchema>,
  ) {
    return this.clubs.accept(user, body.token)
  }
}
