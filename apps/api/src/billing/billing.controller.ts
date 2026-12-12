import {
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  type RawBodyRequest,
  Req,
} from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { billingSimulationSchema, clubBillingSchema, redirectUrlSchema } from '@padelja/shared'
import type { Request } from 'express'
import type { z } from 'zod'
import { ClubRoles, CurrentUser, Public } from '../auth/auth.decorators'
import type { AuthUser } from '../auth/auth.types'
import { ZodBody, ZodResponse } from '../common/zod'
import { BillingService } from './billing.service'

@ApiTags('billing')
@Controller()
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @Get('clubs/:clubId/billing')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(clubBillingSchema)
  status(@Param('clubId') clubId: string) {
    return this.billing.status(clubId)
  }

  @Post('clubs/:clubId/billing/checkout')
  @ClubRoles('ADMIN')
  @ZodResponse(redirectUrlSchema, 201)
  checkout(@Param('clubId') clubId: string, @CurrentUser() user: AuthUser) {
    return this.billing.checkout(clubId, user.email)
  }

  @Post('clubs/:clubId/billing/portal')
  @ClubRoles('ADMIN')
  @ZodResponse(redirectUrlSchema, 201)
  portal(@Param('clubId') clubId: string) {
    return this.billing.portal(clubId)
  }

  /** Développement sans Stripe : rejoue un événement d'abonnement (refusé si Stripe est configuré). */
  @Post('clubs/:clubId/billing/simulate')
  @ClubRoles('ADMIN')
  @ZodResponse(clubBillingSchema, 201)
  simulate(
    @Param('clubId') clubId: string,
    @ZodBody(billingSimulationSchema) body: z.infer<typeof billingSimulationSchema>,
  ) {
    return this.billing.simulate(clubId, body)
  }

  /** Webhooks Stripe du compte de la plateforme (abonnements Club Pro) : https://…/stripe/billing-webhook */
  @Public()
  @Post('stripe/billing-webhook')
  @HttpCode(200)
  webhook(@Req() req: RawBodyRequest<Request>, @Headers('stripe-signature') signature?: string) {
    return this.billing.webhook(req.rawBody, signature)
  }
}
