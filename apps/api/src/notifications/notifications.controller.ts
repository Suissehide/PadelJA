import {
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Put,
} from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import {
  type Locale,
  myNotificationsSchema,
  type NotificationPrefs,
  notificationLogSchema,
  notificationPrefsSchema,
  type PushSubscriptionInput,
  pushSubscriptionSchema,
  spotWatchesSchema,
} from '@padelja/shared'
import { CurrentUser, TournamentRoles } from '../auth/auth.decorators'
import type { AuthUser } from '../auth/auth.types'
import { UiLocale } from '../common/ui-locale'
import { ZodBody, ZodResponse } from '../common/zod'
import { PrismaService } from '../prisma/prisma.service'
import { PushService } from '../push/push.service'
import { NotificationsService } from './notifications.service'

/** Notifications du compte joueur : réglages, appareils, épreuves suivies. */
@ApiTags('me')
@Controller('me')
export class MyNotificationsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly push: PushService,
  ) {}

  @Get('notifications')
  @ZodResponse(myNotificationsSchema)
  mine(@CurrentUser() user: AuthUser) {
    return this.notifications.mine(user.id)
  }

  @Put('notifications')
  @ZodResponse(myNotificationsSchema)
  save(@CurrentUser() user: AuthUser, @ZodBody(notificationPrefsSchema) body: NotificationPrefs) {
    return this.notifications.setPrefs(user.id, body)
  }

  /** Lie cet appareil au compte : il est prévenu pour tous les tournois du joueur. */
  @Post('push')
  @HttpCode(204)
  async subscribe(
    @CurrentUser() user: AuthUser,
    @ZodBody(pushSubscriptionSchema) body: PushSubscriptionInput,
    @UiLocale() locale: Locale,
  ) {
    // Support connecté à la place du joueur : son appareil n'a pas à recevoir ses notifications
    if (user.impersonatedBy)
      throw new ConflictException({
        code: 'IMPERSONATED',
        message: 'Notifications indisponibles pendant une assistance',
      })
    await this.push.subscribeAccount(user.id, body, locale)
  }

  @Get('spot-watches')
  @ZodResponse(spotWatchesSchema)
  watches(@CurrentUser() user: AuthUser) {
    return this.notifications.watches(user.id)
  }

  /** « Me prévenir si une place se libère » sur une épreuve complète. */
  @Put('spot-watches/:eventId')
  @ZodResponse(spotWatchesSchema)
  async watch(
    @CurrentUser() user: AuthUser,
    @Param('eventId') eventId: string,
    @UiLocale() locale: Locale,
  ) {
    const open = await this.prisma.event.count({
      where: {
        id: eventId,
        cancelledAt: null,
        tournament: { status: 'REGISTRATION_OPEN', deletedAt: null },
      },
    })
    if (!open)
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Épreuve introuvable ou inscriptions closes',
      })
    return this.notifications.watch(user.id, eventId, locale)
  }

  @Delete('spot-watches/:eventId')
  @ZodResponse(spotWatchesSchema)
  unwatch(@CurrentUser() user: AuthUser, @Param('eventId') eventId: string) {
    return this.notifications.unwatch(user.id, eventId)
  }
}

@ApiTags('tournaments')
@Controller('tournaments/:tournamentId/notifications')
export class NotificationLogController {
  constructor(private readonly notifications: NotificationsService) {}

  /** Journal des envois aux joueurs : qui a été prévenu, par quel canal. */
  @Get()
  @TournamentRoles('ASSISTANT')
  @ZodResponse(notificationLogSchema)
  log(@Param('tournamentId') tournamentId: string) {
    return this.notifications.log(tournamentId)
  }
}
