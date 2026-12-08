import { z } from 'zod';

/** Source column header → DoctorDM field key (checked against the field list by the API). */
export const importMappingSchema = z.record(z.string().max(200), z.string().max(40));

export const importAnalyzeSchema = z.object({
  mapping: importMappingSchema,
  updateExisting: z.boolean().default(false),
  excludedCities: z.array(z.string().max(120)).max(5000).default([]),
});

export const importStartSchema = importAnalyzeSchema.extend({
  /** Where the data came from, e.g. "Maharashtra Medical Council register, Dec 2026". */
  sourceNote: z.string().trim().min(3, 'Say where this data came from').max(300),
  publish: z.boolean().default(true),
});

/** A Google Sheets link; the API builds the CSV export URL itself (never fetches the given URL). */
export const googleSheetSchema = z.object({
  url: z
    .string()
    .trim()
    .max(500)
    .regex(
      /^https:\/\/docs\.google\.com\/spreadsheets\/d\/[A-Za-z0-9_-]{20,100}(\/.*)?$/,
      'Paste a Google Sheets link (https://docs.google.com/spreadsheets/d/…)',
    ),
});

export const adminListingsQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  kind: z.enum(['institutions', 'professionals']).default('institutions'),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});

export type ImportStartInput = z.infer<typeof importStartSchema>;
export type ImportAnalyzeInput = z.infer<typeof importAnalyzeSchema>;
