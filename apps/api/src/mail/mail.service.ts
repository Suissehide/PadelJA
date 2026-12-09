import { Injectable, Logger } from '@nestjs/common'
import { createTransport, type Transporter } from 'nodemailer'
import { loadEnv } from '../config/env'

export type MailContent = { to: string; subject: string; html: string; text: string }

/**
 * E-mails transactionnels par SMTP : Mailpit en dev (http://localhost:8028), Resend en production.
 * ponytail: envoi direct ; passera par la file pg-boss (nouvel essai si le SMTP tombe) avec PJA-48.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name)
  private readonly env = loadEnv()
  private readonly transport: Transporter | null = this.env.SMTP_URL
    ? createTransport(this.env.SMTP_URL)
    : null

  async send(mail: MailContent) {
    if (!this.transport) {
      this.logger.warn(`SMTP_URL absent : e-mail « ${mail.subject} » non envoyé à ${mail.to}`)
      return
    }
    await this.transport.sendMail({ from: this.env.MAIL_FROM, ...mail })
  }
}
