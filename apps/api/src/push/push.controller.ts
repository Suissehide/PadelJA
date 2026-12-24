import { Controller, HttpCode, Param, Post } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { type Locale, pushSubscriptionSchema } from '@padelja/shared'
import type { z } from 'zod'
import { Public } from '../auth/auth.decorators'
import { UiLocale } from '../common/ui-locale'
import { ZodBody } from '../common/zod'
import { PushService } from './push.service'

@ApiTags('public')
@Controller('public/convocations/:id/push')
export class PushController {
  constructor(private readonly push: PushService) {}

  /** « Me prévenir » sur la page ma paire : appel du match et changement d'horaire. */
  @Public()
  @Post()
  @HttpCode(204)
  async subscribe(
    @Param('id') id: string,
    @ZodBody(pushSubscriptionSchema) body: z.infer<typeof pushSubscriptionSchema>,
    @UiLocale() locale: Locale,
  ) {
    await this.push.subscribe(id, body.token, body.platform, locale)
  }

  /** Désabonnement en un geste. */
  @Public()
  @Post('unsubscribe')
  @HttpCode(204)
  async unsubscribe(
    @Param('id') _id: string,
    @ZodBody(pushSubscriptionSchema) body: z.infer<typeof pushSubscriptionSchema>,
  ) {
    await this.push.unsubscribe(body.token)
  }
}
