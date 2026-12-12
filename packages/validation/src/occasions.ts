import { getOccasion, isIsoDay, type OccasionSettingsShape, daysBetween } from '@doctordm/shared';
import { z } from 'zod';

/**
 * Occasion theme settings (admin "Occasion theme" page), stored as one JSON row in
 * `system_settings` under OCCASION_SETTINGS_KEY. Everything here ends up in public HTML.
 */

const occasionKey = z.string().refine((k) => Boolean(getOccasion(k)), 'Unknown occasion');
const day = z.string().refine(isIsoDay, 'Use a date like 2027-01-26');
/** Greeting text: plain text only, one line. React escapes it; this keeps it short and tidy. */
const line = (max: number) =>
  z
    .string()
    .max(max)
    .transform((v) => v.replace(/\s+/g, ' ').trim());

export const occasionDatesSchema = z
  .object({ from: day, to: day })
  .refine((v) => v.to >= v.from, {
    message: 'The last day must be on or after the first day',
    path: ['to'],
  })
  .refine((v) => daysBetween(v.from, v.to) <= 62, {
    message: 'A theme can run for at most two months',
    path: ['to'],
  });
export type OccasionDates = z.output<typeof occasionDatesSchema>;

export const occasionPartsSchema = z.object({
  colours: z.boolean().default(true),
  greeting: z.boolean().default(true),
  decorations: z.boolean().default(true),
  logoBadge: z.boolean().default(true),
  banners: z.boolean().default(true),
  dashboards: z.boolean().default(true),
});

export const occasionTextSchema = z.object({
  greeting: line(140).default(''),
  banner: line(160).default(''),
});
export type OccasionText = z.output<typeof occasionTextSchema>;

export const occasionSettingsSchema = z.object({
  autoSchedule: z.boolean().default(true),
  parts: occasionPartsSchema.default(occasionPartsSchema.parse({})),
  texts: z.record(z.string(), occasionTextSchema.partial()).default({}),
  manual: z
    .array(z.object({ id: z.string().max(40), key: occasionKey, from: day, to: day }))
    .max(200)
    .default([]),
  changed: z.record(z.string(), z.object({ from: day, to: day })).default({}),
  removed: z.array(z.string().max(60)).max(500).default([]),
  override: z
    .discriminatedUnion('mode', [
      z.object({ mode: z.literal('apply'), key: occasionKey, since: day, until: day }),
      z.object({ mode: z.literal('off'), key: occasionKey, until: day }),
    ])
    .nullable()
    .default(null),
});

export type OccasionSettings = z.output<typeof occasionSettingsSchema>;

// Keep the stored shape and the shared date maths in step.
const _shape: OccasionSettingsShape = {} as OccasionSettings;
void _shape;

export const DEFAULT_OCCASION_SETTINGS: OccasionSettings = occasionSettingsSchema.parse({});

/** Reads a stored value; anything unreadable falls back to defaults so pages never break. */
export function parseOccasionSettings(value: unknown): OccasionSettings {
  const parsed = occasionSettingsSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : DEFAULT_OCCASION_SETTINGS;
}

/** Admin: the switches under "What changes" and the yearly auto-fill. */
export const occasionOptionsSchema = z.object({
  autoSchedule: z.boolean(),
  parts: occasionPartsSchema,
});

/** Public, cookieless beacon: one count per page shown with the theme, tap or lead. */
export const occasionTrackSchema = z.object({
  key: occasionKey,
  event: z.enum(['view', 'tap', 'lead']),
  part: z.enum(['greeting', 'banner', 'badge']).optional(),
});
export type OccasionTrackInput = z.output<typeof occasionTrackSchema>;
