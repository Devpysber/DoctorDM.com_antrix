import { Injectable, Logger } from '@nestjs/common';

export type OutgoingMail = { to: string; subject: string; text: string };

/**
 * Email delivery. Development and tests keep messages in memory and log them; no provider is
 * configured yet (PRD 16.1). A real transport replaces `deliver` once a provider is chosen.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  /** Last messages sent, newest last. Used by tests and the development console. */
  readonly outbox: OutgoingMail[] = [];

  async send(mail: OutgoingMail): Promise<void> {
    this.outbox.push(mail);
    if (this.outbox.length > 50) this.outbox.shift();
    if (process.env.NODE_ENV !== 'production') {
      this.logger.log(`[dev mail] to=${mail.to} subject="${mail.subject}"\n${mail.text}`);
    }
  }
}
