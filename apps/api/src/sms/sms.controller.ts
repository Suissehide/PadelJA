import { Body, Controller, Headers, HttpCode, Post } from '@nestjs/common'
import { ApiExcludeController } from '@nestjs/swagger'
import { Public } from '../auth/auth.decorators'
import { SmsService } from './sms.service'

/** Accusés de réception du fournisseur SMS : https://…/sms/webhook (type DLR, avec signature). */
@ApiExcludeController()
@Controller('sms')
export class SmsController {
  constructor(private readonly sms: SmsService) {}

  @Public()
  @Post('webhook')
  @HttpCode(200)
  async webhook(
    @Headers('x-smsfactor-signature') signature: string | undefined,
    @Body() body: { message_id?: string; status?: number },
  ) {
    await this.sms.receipt(signature, body)
    return { ok: true }
  }
}
