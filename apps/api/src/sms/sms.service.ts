import { Injectable, Logger } from '@nestjs/common';
import { MailService } from '../mail/mail.service';

export type OutgoingSms = { to: string; text: string };

/**
 * SMS delivery for one-time codes. No provider is configured yet: like email, messages are kept
 * in the in-memory outbox (staging shows it at /__staging/outbox/) and logged in development.
 * A real provider (MSG91, Exotel, Twilio …) replaces `send` once credentials and an Indian DLT
 * sender ID and template are registered.
 */
@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);

  constructor(private readonly mail: MailService) {}

  async send(sms: OutgoingSms): Promise<void> {
    // Shares the mail outbox so staging testers see codes in one place.
    this.mail.outbox.push({ to: sms.to, subject: '[SMS]', text: sms.text });
    if (this.mail.outbox.length > 50) this.mail.outbox.shift();
    if (process.env.NODE_ENV !== 'production') {
      this.logger.log(`[dev sms] to=${sms.to}\n${sms.text}`);
    }
  }
}
