import { Injectable, Logger } from '@nestjs/common';
import {
  ensureIndexNowState,
  INDEXNOW_STATE_KEY,
  pingIndexNow,
  SEO_SETTINGS_KEY,
  sitemapLocs,
} from '@doctordm/database';
import { profilePath } from '@doctordm/shared';
import { parseSeoSettings, type SeoSettings } from '@doctordm/validation';
import { AuditService } from '../audit/audit.service';
import type { AuthContext } from '../auth/auth.types';
import { loadEnv } from '../common/config/env';
import { PrismaService } from '../prisma/prisma.service';

/** Search integrations (admin "Search integrations" page) and IndexNow submissions. */
@Injectable()
export class SeoService {
  private readonly logger = new Logger(SeoService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async getSettings() {
    const db = this.prisma.db;
    const [row, state] = await Promise.all([
      db.systemSetting.findUnique({ where: { key: SEO_SETTINGS_KEY } }),
      db.systemSetting.findUnique({ where: { key: INDEXNOW_STATE_KEY } }),
    ]);
    const indexNow = state?.value as
      { lastSubmittedAt?: string | null; lastResult?: unknown } | undefined;
    return {
      settings: parseSeoSettings(row?.value),
      updatedAt: row?.updatedAt ?? null,
      siteUrl: loadEnv().SITE_URL ?? null,
      indexNow: {
        lastSubmittedAt: indexNow?.lastSubmittedAt ?? null,
        lastResult: indexNow?.lastResult ?? null,
      },
    };
  }

  async saveSettings(auth: AuthContext, settings: SeoSettings) {
    const db = this.prisma.db;
    await db.$transaction(async (tx) => {
      const before = await tx.systemSetting.findUnique({ where: { key: SEO_SETTINGS_KEY } });
      await tx.systemSetting.upsert({
        where: { key: SEO_SETTINGS_KEY },
        create: { key: SEO_SETTINGS_KEY, value: settings, updatedById: auth.userId },
        update: { value: settings, updatedById: auth.userId },
      });
      await this.audit.log(
        {
          actorId: auth.userId,
          action: 'settings.seo_updated',
          entityType: 'system_setting',
          entityId: null,
          before: (before?.value as object | undefined) ?? {},
          after: settings,
        },
        tx,
      );
    });
    // Create the IndexNow key now, so the key file is live before the first submission.
    if (settings.indexNowEnabled) await ensureIndexNowState(db);
    return this.getSettings();
  }

  /**
   * City, area and care landing pages, read from the site's own sitemap because the website
   * decides which of them have enough listings. Empty when the site cannot be reached.
   */
  private async landingUrls(siteUrl: string | undefined): Promise<string[]> {
    if (!siteUrl) return [];
    try {
      const res = await fetch(new URL('/sitemaps/locations.xml', siteUrl), {
        signal: AbortSignal.timeout(15_000),
      });
      return res.ok ? sitemapLocs(await res.text()) : [];
    } catch (err) {
      this.logger.warn(`Landing pages not added to IndexNow: ${String(err)}`);
      return [];
    }
  }

  /**
   * Staff "submit now": the given URLs, or every profile changed since the last submission
   * plus the landing pages.
   */
  async submitNow(auth: AuthContext, urls?: string[]) {
    const siteUrl = loadEnv().SITE_URL;
    const extraUrls = urls ? [] : await this.landingUrls(siteUrl);
    const result = await pingIndexNow(this.prisma.db, { siteUrl, urls, extraUrls, force: true });
    await this.audit.log({
      actorId: auth.userId,
      action: 'seo.indexnow_submitted',
      entityType: 'system_setting',
      after: { submitted: result?.submitted ?? 0, statuses: result?.statuses ?? [] },
    });
    return { siteUrl: siteUrl ?? null, result };
  }

  /**
   * Tells IndexNow that a professional's public page changed (claim approved or suspended).
   * Fire-and-forget: it never delays or fails the caller.
   */
  notifyProfessionalChanged(professionalId: string | null) {
    const siteUrl = loadEnv().SITE_URL;
    if (!professionalId || !siteUrl) return;
    void (async () => {
      const p = await this.prisma.db.professional.findFirst({
        where: {
          id: professionalId,
          recordStatus: 'ACTIVE',
          visibility: 'PUBLIC',
          deletedAt: null,
        },
        select: { slug: true },
      });
      if (!p) return;
      await pingIndexNow(this.prisma.db, {
        siteUrl,
        urls: [new URL(profilePath.professional(p.slug), siteUrl).toString()],
      });
    })().catch((err: unknown) => this.logger.warn(`IndexNow ping failed: ${String(err)}`));
  }

  /** Same as notifyProfessionalChanged, for a clinic or hospital page. */
  notifyInstitutionChanged(institutionId: string | null) {
    const siteUrl = loadEnv().SITE_URL;
    if (!institutionId || !siteUrl) return;
    void (async () => {
      const i = await this.prisma.db.institution.findFirst({
        where: { id: institutionId, recordStatus: 'ACTIVE', visibility: 'PUBLIC', deletedAt: null },
        select: { slug: true, type: true },
      });
      if (!i) return;
      await pingIndexNow(this.prisma.db, {
        siteUrl,
        urls: [new URL(profilePath.institution(i.slug, i.type), siteUrl).toString()],
      });
    })().catch((err: unknown) => this.logger.warn(`IndexNow ping failed: ${String(err)}`));
  }
}
