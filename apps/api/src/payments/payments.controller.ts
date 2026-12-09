import {
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Put,
  type RawBodyRequest,
  Req,
} from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { clubPaymentsSchema, feePolicySchema, redirectUrlSchema } from '@padelja/shared'
import type { Request } from 'express'
import type { z } from 'zod'
import { ClubRoles, Public } from '../auth/auth.decorators'
import { ZodBody, ZodResponse } from '../common/zod'
import { PaymentsService } from './payments.service'

@ApiTags('payments')
@Controller()
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get('clubs/:clubId/payments')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(clubPaymentsSchema)
  status(@Param('clubId') clubId: string) {
    return this.payments.status(clubId)
  }

  @Post('clubs/:clubId/payments/onboarding')
  @ClubRoles('ADMIN')
  @ZodResponse(redirectUrlSchema, 201)
  onboarding(@Param('clubId') clubId: string) {
    return this.payments.onboarding(clubId)
  }

  @Put('clubs/:clubId/payments/fees')
  @ClubRoles('ADMIN')
  @ZodResponse(clubPaymentsSchema)
  fees(
    @Param('clubId') clubId: string,
    @ZodBody(feePolicySchema) body: z.infer<typeof feePolicySchema>,
  ) {
    return this.payments.setFeePolicy(clubId, body.feePaidByPlayer)
  }

  @Public()
  @Post('public/registrations/:token/checkout')
  @ZodResponse(redirectUrlSchema, 201)
  checkout(@Param('token') token: string) {
    return this.payments.checkout(token)
  }

  /** Webhooks Stripe Connect (comptes des clubs) : https://…/stripe/webhook */
  @Public()
  @Post('stripe/webhook')
  @HttpCode(200)
  webhook(@Req() req: RawBodyRequest<Request>, @Headers('stripe-signature') signature?: string) {
    return this.payments.webhook(req.rawBody, signature)
  }
}
