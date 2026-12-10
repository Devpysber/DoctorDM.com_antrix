import { Injectable } from '@nestjs/common';
import { SALES_SETTINGS_KEY } from '@doctordm/database';
import { parseSalesSettings, type SalesSettings } from '@doctordm/validation';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import type { AuthContext } from '../auth/auth.types';
import { loadEnv } from '../common/config/env';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';

const SECRET_KEY = 'sales.secret';

/** Sales settings saved by managers (system_settings), and the signing secret for email links. */
@Injectable()
export class SalesSettingsService {
  private secret?: Buffer;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
  ) {}

  async get(): Promise<SalesSettings> {
    const row = await this.prisma.db.systemSetting.findUnique({
      where: { key: SALES_SETTINGS_KEY },
    });
    return parseSalesSettings(row?.value);
  }

  async update(auth: AuthContext, input: SalesSettings) {
    const before = await this.get();
    await this.prisma.db.$transaction(async (tx) => {
      await tx.systemSetting.upsert({
        where: { key: SALES_SETTINGS_KEY },
        create: { key: SALES_SETTINGS_KEY, value: input, updatedById: auth.userId },
        update: { value: input, updatedById: auth.userId },
      });
      await this.audit.log(
        {
          actorId: auth.userId,
          action: 'sales.settings_updated',
          entityType: 'system_setting',
          before,
          after: input,
        },
        tx,
      );
    });
    return this.status();
  }

  /** Settings plus what the server has configured (never the secrets themselves). */
  async status() {
    const env = loadEnv();
    return {
      settings: await this.get(),
      ai: {
        configured: Boolean(env.AI_API_BASE_URL && env.AI_API_KEY),
        model: env.AI_API_BASE_URL ? env.AI_MODEL : null,
        host: env.AI_API_BASE_URL ? new URL(env.AI_API_BASE_URL).host : null,
      },
      whatsappCloudApi: Boolean(env.WHATSAPP_CLOUD_TOKEN && env.WHATSAPP_CLOUD_PHONE_NUMBER_ID),
      automations: env.SALES_AUTOMATIONS === 'on',
      /** True when SMTP is configured, so digests and sequences really go out. */
      emailSending: this.mail.enabled,
    };
  }

  // ── Signed tokens for email links (unsubscribe) ───────────────────────────────

  private async key(): Promise<Buffer> {
    if (this.secret) return this.secret;
    const db = this.prisma.db;
    const fresh = randomBytes(32).toString('base64url');
    // First writer wins; everyone reads the stored value.
    await db.systemSetting.upsert({
      where: { key: SECRET_KEY },
      create: { key: SECRET_KEY, value: { secret: fresh } },
      update: {},
    });
    const row = await db.systemSetting.findUniqueOrThrow({ where: { key: SECRET_KEY } });
    this.secret = Buffer.from((row.value as { secret: string }).secret);
    return this.secret;
  }

  async sign(purpose: string, id: string): Promise<string> {
    const mac = createHmac('sha256', await this.key())
      .update(`${purpose}:${id}`)
      .digest('base64url');
    return `${id}.${mac.slice(0, 32)}`;
  }

  /** The id inside a token from sign(), or null when it was not signed by us. */
  async verify(purpose: string, token: string): Promise<string | null> {
    const [id, mac] = token.split('.');
    if (!id || !mac || !/^[0-9a-f-]{36}$/.test(id)) return null;
    const expected = (await this.sign(purpose, id)).split('.')[1]!;
    const a = Buffer.from(mac);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b) ? id : null;
  }
}
