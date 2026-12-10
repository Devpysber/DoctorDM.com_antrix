import { Injectable, Logger } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { loadEnv } from '../common/config/env';

export type OutgoingMail = { to: string; subject: string; text: string };

/**
 * Sends email over SMTP when SMTP_HOST is configured. Without it (development, tests) messages
 * only go to `outbox` and the dev log. A failed send is logged and never breaks the request that
 * triggered it: the user can ask for a new code.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  /** Last 50 messages, for development and the staging outbox page. Delivered ones lose their text. */
  readonly outbox: (OutgoingMail & { delivery?: 'sent' | 'failed' })[] = [];
  private transport?: Transporter | null;
  private from = '';
  private replyTo?: string;

  private smtp(): Transporter | null {
    if (this.transport !== undefined) return this.transport;
    const env = loadEnv();
    if (!env.SMTP_HOST) return (this.transport = null);
    this.from = env.MAIL_FROM ?? env.SMTP_USER ?? '';
    this.replyTo = env.MAIL_REPLY_TO;
    this.transport = createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
    this.logger.log(`Sending email through ${env.SMTP_HOST}:${env.SMTP_PORT} as ${this.from}`);
    return this.transport;
  }

  get enabled() {
    return this.smtp() !== null;
  }

  async send(mail: OutgoingMail): Promise<void> {
    const transport = this.smtp();
    const entry: (typeof this.outbox)[number] = { ...mail };
    this.outbox.push(entry);
    if (this.outbox.length > 50) this.outbox.shift();
    if (!transport) {
      if (process.env.NODE_ENV !== 'production') {
        this.logger.log(`[dev mail] to=${mail.to} subject="${mail.subject}"\n${mail.text}`);
      }
      return;
    }
    try {
      await transport.sendMail({
        from: this.from,
        replyTo: this.replyTo,
        to: mail.to,
        subject: mail.subject,
        text: mail.text,
      });
      entry.delivery = 'sent';
      // Delivered: keep no copy of codes or links in memory.
      entry.text = '(delivered by email; text not kept)';
    } catch (err) {
      entry.delivery = 'failed';
      this.logger.error(
        `Email to ${mail.to} ("${mail.subject}") failed: ${(err as Error).message}`,
      );
    }
  }
}
