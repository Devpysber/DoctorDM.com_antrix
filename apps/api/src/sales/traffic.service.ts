import { Injectable } from '@nestjs/common';
import type { TrackInput } from '@doctordm/validation';
import { PrismaService } from '../prisma/prisma.service';
import { classifyPath, isBot } from './traffic';

const PUBLIC = { recordStatus: 'ACTIVE', visibility: 'PUBLIC', deletedAt: null } as const;
/** India time: a "day" in the reports is an IST calendar day. */
export const IST_TODAY = `(now() AT TIME ZONE 'Asia/Kolkata')::date`;

/**
 * First-party, cookieless traffic counts: one daily counter per page type and per listing.
 * No visitor identifiers, IP addresses or query strings are stored, so this needs no cookie
 * consent. Feeds the admin dashboard and the per-listing results reports.
 */
@Injectable()
export class TrafficService {
  /** slug -> listing id (null = not found), so most beacons cost one write. */
  private readonly slugs = new Map<string, string | null>();

  constructor(private readonly prisma: PrismaService) {}

  async record(input: TrackInput, userAgent: string | undefined): Promise<void> {
    if (isBot(userAgent)) return;
    const c = classifyPath(input.path);
    if (!c) return;
    const db = this.prisma.db;
    if (input.event === 'view') {
      await db.$executeRawUnsafe(
        `INSERT INTO site_traffic_daily (day, page_type, views) VALUES (${IST_TODAY}, $1, 1)
         ON CONFLICT (day, page_type) DO UPDATE SET views = site_traffic_daily.views + 1`,
        c.pageType,
      );
    }
    if (!c.listing) return;
    const id = await this.listingId(c.listing.kind, c.listing.slug);
    if (!id) return;
    const col = input.event === 'view' ? 'views' : 'whatsapp_opens';
    await db.$executeRawUnsafe(
      `INSERT INTO listing_stats_daily (day, subject_kind, subject_id, ${col})
       VALUES (${IST_TODAY}, $1, $2::uuid, 1)
       ON CONFLICT (day, subject_id) DO UPDATE SET ${col} = listing_stats_daily.${col} + 1`,
      c.listing.kind,
      id,
    );
  }

  private async listingId(kind: 'institution' | 'professional', slug: string) {
    const key = `${kind}:${slug}`;
    if (this.slugs.has(key)) return this.slugs.get(key)!;
    const db = this.prisma.db;
    const row =
      kind === 'institution'
        ? await db.institution.findFirst({ where: { slug, ...PUBLIC }, select: { id: true } })
        : await db.professional.findFirst({ where: { slug, ...PUBLIC }, select: { id: true } });
    if (this.slugs.size > 20_000) this.slugs.clear();
    this.slugs.set(key, row?.id ?? null);
    return row?.id ?? null;
  }
}
