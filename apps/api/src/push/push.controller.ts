import { Controller, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { ThrottlerGuard } from '@nestjs/throttler'
import {
  type Locale,
  type PushSubscriptionInput,
  pushKeySchema,
  pushSubscriptionSchema,
  pushUnsubscribeSchema,
} from '@padelja/shared'
import { Public } from '../auth/auth.decorators'
import { UiLocale } from '../common/ui-locale'
import { ZodBody, ZodResponse } from '../common/zod'
import { PushService } from './push.service'

@ApiTags('public')
@Public()
@UseGuards(ThrottlerGuard)
@Controller('public')
export class PushController {
  constructor(private readonly push: PushService) {}

  /** Clé publique demandée par le navigateur pour s'abonner (Web Push). */
  @Get('push-key')
  @ZodResponse(pushKeySchema)
  key() {
    return { key: this.push.webKey }
  }

  /**
   * Appareil coupé ou déconnecté du compte. Sans session : elle peut être déjà finie, et connaître le
   * jeton, secret de l'appareil, suffit à prouver que c'est le sien.
   */
  @Post('push/unsubscribe')
  @HttpCode(204)
  async forget(@ZodBody(pushUnsubscribeSchema) body: { token: string }) {
    await this.push.unsubscribe(body.token)
  }

  /** « Me prévenir » sur la page ma paire : appel du match et changement d'horaire, sans compte. */
  @Post('convocations/:id/push')
  @HttpCode(204)
  async subscribe(
    @Param('id') id: string,
    @ZodBody(pushSubscriptionSchema) body: PushSubscriptionInput,
    @UiLocale() locale: Locale,
  ) {
    await this.push.subscribe(id, body, locale)
  }

  /** Désabonnement en un geste. */
  @Post('convocations/:id/push/unsubscribe')
  @HttpCode(204)
  async unsubscribe(
    @Param('id') _id: string,
    @ZodBody(pushUnsubscribeSchema) body: { token: string },
  ) {
    await this.push.unsubscribe(body.token)
  }
}
