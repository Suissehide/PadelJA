import {
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  type RawBodyRequest,
  Req,
} from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import {
  cancelEventResultSchema,
  cashSummarySchema,
  clubPaymentsSchema,
  onSitePaymentSchema,
  paymentPolicySchema,
  paymentSyncSchema,
  redirectUrlSchema,
  refundResultSchema,
  refundSchema,
  updatePaymentSchema,
} from '@padelja/shared'
import type { Request } from 'express'
import type { z } from 'zod'
import { ClubRoles, CurrentUser, Public, TournamentRoles } from '../auth/auth.decorators'
import type { AuthUser } from '../auth/auth.types'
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

  @Put('clubs/:clubId/payments/policy')
  @ClubRoles('ADMIN')
  @ZodResponse(clubPaymentsSchema)
  policy(
    @Param('clubId') clubId: string,
    @ZodBody(paymentPolicySchema) body: z.infer<typeof paymentPolicySchema>,
  ) {
    return this.payments.setPolicy(clubId, body)
  }

  /** Remboursement en un clic depuis la fiche paire (JAP du tournoi). */
  @Post('tournaments/:tournamentId/payments/:paymentId/refund')
  @TournamentRoles('JAP')
  @ZodResponse(refundResultSchema, 201)
  async refund(
    @Param('tournamentId') tournamentId: string,
    @Param('paymentId') paymentId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(refundSchema) body: z.infer<typeof refundSchema>,
  ) {
    await this.payments.assertInTournament(paymentId, tournamentId)
    // En ligne : remboursé par Stripe. Sur place : l'argent rendu à la main est noté.
    return this.payments.refund(paymentId, { ...body, manual: true }, user.id)
  }

  /** Relit un paiement en ligne sur Stripe (remboursement ou litige fait hors de Padel JA). */
  @Post('tournaments/:tournamentId/payments/:paymentId/sync')
  @TournamentRoles('JAP')
  @ZodResponse(paymentSyncSchema, 201)
  sync(@Param('tournamentId') tournamentId: string, @Param('paymentId') paymentId: string) {
    return this.payments.syncFromStripe(tournamentId, paymentId)
  }

  /** Correction d'un encaissement saisi à la main (mode, montant, annulé, rendu). */
  @Patch('tournaments/:tournamentId/payments/:paymentId')
  @TournamentRoles('JAP')
  @HttpCode(204)
  async update(
    @Param('tournamentId') tournamentId: string,
    @Param('paymentId') paymentId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(updatePaymentSchema) body: z.infer<typeof updatePaymentSchema>,
  ) {
    await this.payments.updateManual(tournamentId, paymentId, body, user.id)
  }

  @Post('tournaments/:tournamentId/events/:eventId/cancel')
  @TournamentRoles('JAP')
  @ZodResponse(cancelEventResultSchema, 201)
  cancel(
    @Param('tournamentId') tournamentId: string,
    @Param('eventId') eventId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.payments.cancelEvent(tournamentId, eventId, user.id)
  }

  /** Encaissement sur place au pointage (adjoint ou JAP), rejouable hors ligne. */
  @Post('tournaments/:tournamentId/payments/on-site')
  @TournamentRoles('ASSISTANT')
  @HttpCode(204)
  async onSite(
    @Param('tournamentId') tournamentId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(onSitePaymentSchema) body: z.infer<typeof onSitePaymentSchema>,
  ) {
    await this.payments.recordOnSite(tournamentId, user.id, body)
  }

  @Delete('tournaments/:tournamentId/payments/:paymentId')
  @TournamentRoles('JAP')
  @HttpCode(204)
  async cancelOnSite(
    @Param('tournamentId') tournamentId: string,
    @Param('paymentId') paymentId: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.payments.cancelOnSite(tournamentId, paymentId, user.id)
  }

  @Get('tournaments/:tournamentId/payments/summary')
  @TournamentRoles('JAP')
  @ZodResponse(cashSummarySchema)
  summary(@Param('tournamentId') tournamentId: string) {
    return this.payments.summary(tournamentId)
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
