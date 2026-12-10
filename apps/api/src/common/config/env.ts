import { z } from 'zod';

/**
 * Environment variables are validated once at startup. The app refuses to boot
 * with missing or malformed configuration rather than falling back to defaults.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  WEB_ORIGIN: z.url().default('http://localhost:3000'),
  DATABASE_URL: z.string().startsWith('postgresql://').optional(),
  /** Sessions last this long; each login creates a new one. */
  SESSION_TTL_HOURS: z.coerce
    .number()
    .int()
    .min(1)
    .max(24 * 30)
    .default(24 * 7),
  /** Directory for private claim documents in development. Production uses private object storage. */
  PRIVATE_STORAGE_DIR: z.string().default('./storage/private'),
  /**
   * Public origin of the website (e.g. https://www.doctordm.com). Used to build absolute URLs
   * for IndexNow. Leave unset in development so nothing is ever submitted to search engines.
   */
  SITE_URL: z.url().optional(),
  /**
   * How callback leads confirm the patient's mobile. `off` (default until an SMS provider is set
   * up): no code; leads are saved unverified and staff confirm them by phone. `sms`: one-time code.
   */
  LEAD_PHONE_VERIFICATION: z.enum(['off', 'sms']).default('off'),
  /**
   * Optional AI for the sales CRM (next calls, pitch drafts): any OpenAI-compatible chat API,
   * e.g. Groq (https://api.groq.com/openai/v1), OpenRouter (https://openrouter.ai/api/v1) or a
   * self-hosted Ollama (http://localhost:11434/v1) running an open-source model. Without it the
   * CRM uses its built-in rule-based scoring and message templates.
   */
  AI_API_BASE_URL: z.url().optional(),
  AI_API_KEY: z.string().min(1).optional(),
  AI_MODEL: z.string().min(1).default('llama-3.3-70b-versatile'),
  /**
   * Official WhatsApp Business (Meta Cloud) API, once approved. Until then the site uses free
   * click-to-chat links (wa.me) and these stay unset.
   */
  WHATSAPP_CLOUD_TOKEN: z.string().min(1).optional(),
  WHATSAPP_CLOUD_PHONE_NUMBER_ID: z.string().regex(/^\d+$/).optional(),
  WHATSAPP_WEBHOOK_VERIFY_TOKEN: z.string().min(16).optional(),
  WHATSAPP_APP_SECRET: z.string().min(16).optional(),
  /** Background sales automations (scoring, conversions, sequences, digests). */
  SALES_AUTOMATIONS: z.enum(['on', 'off']).default('on'),
  /**
   * Outgoing email over SMTP (e.g. smtp.hostinger.com, port 465). Without SMTP_HOST nothing is
   * sent: messages only go to the in-memory outbox (development and tests).
   */
  SMTP_HOST: z.string().min(1).optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(465),
  SMTP_USER: z.string().min(1).optional(),
  SMTP_PASSWORD: z.string().min(1).optional(),
  /** Sender shown to recipients, e.g. `DoctorDM <noreply@doctordm.com>`. Defaults to SMTP_USER. */
  MAIL_FROM: z.string().min(3).optional(),
  /** Where replies go, e.g. info@doctordm.com (the noreply mailbox is not read). */
  MAIL_REPLY_TO: z.email().optional(),
  SWAGGER_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
});

export type Env = z.infer<typeof envSchema>;

const withMailCheck = envSchema.superRefine((env, ctx) => {
  if (env.SMTP_HOST && (!env.SMTP_USER || !env.SMTP_PASSWORD)) {
    ctx.addIssue({
      code: 'custom',
      path: ['SMTP_USER'],
      message: 'SMTP_USER and SMTP_PASSWORD are required when SMTP_HOST is set',
    });
  }
});

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = withMailCheck.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  return parsed.data;
}
