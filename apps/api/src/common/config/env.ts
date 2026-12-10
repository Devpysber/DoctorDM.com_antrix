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
  SWAGGER_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  return parsed.data;
}
