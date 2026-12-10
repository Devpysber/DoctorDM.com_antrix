import { Logger } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { loadEnv } from '../common/config/env';

/**
 * How DoctorDM talks on WhatsApp. Today: free click-to-chat links (wa.me), where the patient
 * sends the first message from their own WhatsApp and staff reply from the WhatsApp Business
 * app. Later: the official WhatsApp Business (Meta Cloud) API, which can also send messages and
 * receive them by webhook. Code depends on this interface only, so switching is configuration.
 */
export interface WhatsAppProvider {
  readonly name: 'click_to_chat' | 'cloud_api';
  /** A link that opens a chat with `toDigits` with `text` typed in. */
  chatLink(toDigits: string, text: string): string;
  /** Send a text message (only inside WhatsApp's 24-hour customer service window). */
  sendText?(toDigits: string, text: string): Promise<boolean>;
}

export class ClickToChatProvider implements WhatsAppProvider {
  readonly name = 'click_to_chat' as const;
  chatLink(toDigits: string, text: string) {
    return `https://wa.me/${toDigits}?text=${encodeURIComponent(text)}`;
  }
}

/** Meta's WhatsApp Cloud API (graph.facebook.com). Used once the official API is approved. */
export class CloudApiProvider implements WhatsAppProvider {
  readonly name = 'cloud_api' as const;
  private readonly logger = new Logger('WhatsAppCloudApi');
  private readonly links = new ClickToChatProvider();

  constructor(
    private readonly token: string,
    private readonly phoneNumberId: string,
  ) {}

  chatLink(toDigits: string, text: string) {
    return this.links.chatLink(toDigits, text);
  }

  async sendText(toDigits: string, text: string): Promise<boolean> {
    try {
      const res = await fetch(`https://graph.facebook.com/v21.0/${this.phoneNumberId}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: toDigits,
          type: 'text',
          text: { body: text.slice(0, 4096) },
        }),
      });
      if (!res.ok) this.logger.warn(`WhatsApp send failed with HTTP ${res.status}`);
      return res.ok;
    } catch (e) {
      this.logger.warn(`WhatsApp send failed: ${(e as Error).message}`);
      return false;
    }
  }
}

export function whatsappProvider(): WhatsAppProvider {
  const env = loadEnv();
  return env.WHATSAPP_CLOUD_TOKEN && env.WHATSAPP_CLOUD_PHONE_NUMBER_ID
    ? new CloudApiProvider(env.WHATSAPP_CLOUD_TOKEN, env.WHATSAPP_CLOUD_PHONE_NUMBER_ID)
    : new ClickToChatProvider();
}

/** Meta signs webhook bodies with the app secret (X-Hub-Signature-256: sha256=<hex>). */
export function validWebhookSignature(raw: Buffer, header: string | undefined, secret: string) {
  if (!header?.startsWith('sha256=')) return false;
  const expected = createHmac('sha256', secret).update(raw).digest('hex');
  const a = Buffer.from(header.slice(7));
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
