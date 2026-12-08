import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { ImportBatch, ImportChannel, Prisma } from '@doctordm/database';
import {
  ADMIN_DATA_SOURCES,
  DATA_SOURCES,
  IMPORT_FIELDS,
  ImportEngine,
  TEMPLATE_CSV,
  addToReport,
  applyMapping,
  blockedReason,
  emptyReport,
  guessSourceKind,
  looksLikePatientData,
  readTable,
  saveImportRow,
  stripBlocked,
  suggestMapping,
  validateMapping,
  type ColumnMapping,
  type FileReport,
  type RowResult,
  type SourceKindGuess,
  type Table,
} from '@doctordm/database/dist/import';
import type { ImportAnalyzeInput, ImportStartInput } from '@doctordm/validation';
import { createHash } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import type { AuthContext } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';

export const IMPORT_MAX_BYTES = 20 * 1024 * 1024;
const MAX_ROWS = 50_000;
const SHEET_SETTING = 'imports.google_sheet';
const LIST_LIMIT = 100;

type Upload = { buffer: Buffer; originalname: string; size: number };

/**
 * Admin import wizard (PRD 19.9): upload → analyse → map columns → duplicates & cities →
 * preview → run with progress. Every write goes through the same ImportEngine as the CLI, so
 * the rules are identical: no ratings, reviews, photos or emails; owner-managed records are
 * never edited; every row is recorded in import_rows with its outcome.
 */
@Injectable()
export class ImportsService {
  private readonly log = new Logger(ImportsService.name);
  /** Imports running in this API process; a cancel request flips the flag. */
  private readonly running = new Map<string, { cancel: boolean }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  get db() {
    return this.prisma.db;
  }

  template() {
    return TEMPLATE_CSV;
  }

  fields() {
    return IMPORT_FIELDS;
  }

  // ─────────────────────────────── Upload ───────────────────────────────

  async upload(a: AuthContext, file: Upload | undefined, channel: ImportChannel = 'ADMIN_UPLOAD') {
    if (!file?.buffer?.length)
      throw new BadRequestException('Choose a CSV or Excel file to upload.');
    if (file.size > IMPORT_MAX_BYTES)
      throw new BadRequestException('The file is larger than 20 MB.');
    const name = file.originalname.replace(/[^\w .()[\]-]/g, '_').slice(0, 200) || 'upload.csv';
    const table = await this.parse(file.buffer, name);
    const kind = guessSourceKind(table.headers);
    const dataSource = await this.dataSourceFor(kind, channel);
    const sha = createHash('sha256').update(file.buffer).digest('hex');

    let mapping = suggestMapping(table.headers);
    if (channel === 'GOOGLE_SHEET') {
      // Reuse the mapping of the last sheet import when the columns are the same.
      const last = await this.db.importBatch.findFirst({
        where: { channel: 'GOOGLE_SHEET', status: { not: 'DRAFT' } },
        orderBy: { startedAt: 'desc' },
      });
      const lastMapping = (last?.mapping ?? null) as ColumnMapping | null;
      if (lastMapping && Object.keys(lastMapping).every((h) => table.headers.includes(h)))
        mapping = lastMapping;
    }

    const batch = await this.db.importBatch.create({
      data: {
        dataSourceId: dataSource.id,
        fileName: name,
        fileSha256: sha,
        rowCount: table.rows.length,
        status: 'DRAFT',
        channel,
        mapping: mapping as Prisma.InputJsonValue,
        importedBy: a.email,
        createdById: a.userId,
        upload: {
          create: {
            content: new Uint8Array(file.buffer),
            contentType: /\.xlsx$/i.test(name)
              ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
              : 'text/csv',
          },
        },
      },
    });
    await this.audit.log({
      actorId: a.userId,
      action: 'import.uploaded',
      entityType: 'import_batch',
      entityId: batch.id,
      after: { fileName: name, rows: table.rows.length, channel },
    });
    return this.describe(batch, table);
  }

  private async parse(bytes: Buffer, name: string): Promise<Table> {
    let table: Table;
    try {
      table = await readTable(bytes, name);
    } catch (err) {
      throw new BadRequestException(
        err instanceof Error ? err.message : 'Could not read the file.',
      );
    }
    if (!table.headers.length) throw new BadRequestException('The file has no header row.');
    if (!table.rows.length)
      throw new BadRequestException('The file has a header row but no listings.');
    if (table.rows.length > MAX_ROWS)
      throw new BadRequestException(
        `Split the file: at most ${MAX_ROWS.toLocaleString('en-IN')} rows per import.`,
      );
    const patient = looksLikePatientData(table.headers);
    if (patient)
      throw new BadRequestException(
        `This file has a "${patient}" column and looks like patient data. DoctorDM never stores patient information, so it was not uploaded.`,
      );
    return table;
  }

  private dataSourceFor(kind: SourceKindGuess, channel: ImportChannel) {
    const src =
      kind !== 'generic'
        ? { ...DATA_SOURCES[kind], kind: 'PUBLIC_WEB' as const }
        : {
            ...ADMIN_DATA_SOURCES[channel === 'GOOGLE_SHEET' ? 'sheet' : 'upload'],
            kind: 'ADMIN_ENTRY' as const,
          };
    return this.db.dataSource.upsert({
      where: { code: src.code },
      update: {},
      create: { code: src.code, name: src.name, kind: src.kind, licenceNotes: src.licenceNotes },
    });
  }

  /** What the wizard shows after upload: columns, samples, suggested mapping, warnings. */
  private async describe(batch: ImportBatch, table: Table) {
    const previous = await this.db.importBatch.findFirst({
      where: { fileSha256: batch.fileSha256, status: 'COMPLETED', id: { not: batch.id } },
      orderBy: { startedAt: 'desc' },
      select: { startedAt: true },
    });
    return {
      id: batch.id,
      status: batch.status,
      fileName: batch.fileName,
      channel: batch.channel,
      rowCount: table.rows.length,
      sourceKind: guessSourceKind(table.headers),
      alreadyImportedAt: previous?.startedAt ?? null,
      mapping: (batch.mapping ?? {}) as ColumnMapping,
      columns: table.headers.map((header) => ({
        header,
        blocked: blockedReason(header),
        filled: table.rows.filter((r) => r.record[header] != null && r.record[header] !== '')
          .length,
        samples: blockedReason(header)
          ? []
          : table.rows
              .map((r) => r.record[header])
              .filter((v) => v != null && v !== '')
              .slice(0, 3)
              .map((v) => String(v).slice(0, 120)),
      })),
    };
  }

  private async load(id: string) {
    const batch = await this.db.importBatch.findUnique({
      where: { id },
      include: { upload: true },
    });
    if (!batch || batch.channel === 'CLI') throw new NotFoundException('Import not found.');
    return batch;
  }

  private async tableOf(batch: ImportBatch & { upload: { content: Uint8Array } | null }) {
    if (!batch.upload)
      throw new ConflictException('The uploaded file is no longer stored. Upload it again.');
    return readTable(Buffer.from(batch.upload.content), batch.fileName);
  }

  async get(id: string) {
    const batch = await this.load(id);
    const base = {
      id: batch.id,
      status: batch.status,
      fileName: batch.fileName,
      rowCount: batch.rowCount,
      processedRows: batch.processedRows,
      stats: batch.stats as FileReport | null,
      error: batch.error,
      startedAt: batch.startedAt,
      finishedAt: batch.finishedAt,
      active: this.running.has(batch.id),
    };
    if (batch.status !== 'DRAFT') return base;
    return { ...base, ...(await this.describe(batch, await this.tableOf(batch))) };
  }

  // ─────────────────────────────── Analyse (dry run) ───────────────────────────────

  private checkMapping(table: Table, mapping: Record<string, string>): ColumnMapping {
    const clean = Object.fromEntries(Object.entries(mapping).filter(([, f]) => f)) as ColumnMapping;
    const problems = validateMapping(table.headers, clean);
    if (problems.length) throw new BadRequestException(problems.join(' '));
    return clean;
  }

  /**
   * Runs the whole file through the engine without writing anything: counts, cities,
   * duplicates and a preview of what each row would do.
   */
  async analyze(id: string, input: ImportAnalyzeInput) {
    const batch = await this.load(id);
    if (batch.status !== 'DRAFT') throw new ConflictException('This import has already started.');
    const table = await this.tableOf(batch);
    const mapping = this.checkMapping(table, input.mapping);
    await this.db.importBatch.update({
      where: { id },
      data: { mapping: mapping as Prisma.InputJsonValue },
    });
    const kind = guessSourceKind(table.headers);

    const engine = await ImportEngine.create(this.db, {
      dryRun: true,
      publish: true,
      updateExisting: input.updateExisting,
      collectedAt: new Date(),
      dataSourceId: null,
      excludedCities: new Set(input.excludedCities),
      sourceLabel: batch.fileName,
    });
    engine.batchId = `dry:${id}`;

    const report = emptyReport(batch.fileName, 'mapped', table.rows.length);
    const cities = new Map<
      string,
      { key: string; name: string; stateName: string; rows: number; excluded: boolean }
    >();
    const duplicates: ReturnType<typeof previewRow>[] = [];
    const preview: ReturnType<typeof previewRow>[] = [];
    const kinds = { institution: 0, doctor: 0 };
    let protectedMatches = 0;

    for (const row of table.rows) {
      const mapped = applyMapping(row.record, mapping, kind);
      const r = await engine.process(mapped);
      addToReport(report, r);
      kinds[r.kind]++;
      if (r.city) {
        const c = cities.get(r.city.key) ?? {
          ...r.city,
          rows: 0,
          excluded: input.excludedCities.includes(r.city.key),
        };
        c.rows++;
        cities.set(r.city.key, c);
      }
      if (r.skipReason?.includes('owner-managed')) protectedMatches++;
      const p = previewRow(
        row.rowNumber,
        mapped.kind === 'doctor' ? mapped.doctor?.fullName : mapped.listing.name,
        r,
      );
      if (r.match && duplicates.length < 200) duplicates.push(p);
      if (preview.length < 200) preview.push(p);
    }

    const known = await this.db.city.findMany({
      where: { slug: { in: [...cities.values()].map((c) => c.key.split('|')[1]!) } },
      select: { slug: true, state: { select: { code: true } } },
    });
    const existing = new Set(known.map((c) => `${c.state.code}|${c.slug}`));
    return {
      report,
      kinds,
      protectedMatches,
      cities: [...cities.values()]
        .map((c) => ({ ...c, isNew: !existing.has(c.key) }))
        .sort((x, y) => y.rows - x.rows),
      duplicates,
      preview,
    };
  }

  // ─────────────────────────────── Run ───────────────────────────────

  async start(a: AuthContext, id: string, input: ImportStartInput) {
    const batch = await this.load(id);
    if (batch.status !== 'DRAFT') throw new ConflictException('This import has already started.');
    const table = await this.tableOf(batch);
    const mapping = this.checkMapping(table, input.mapping);
    const options = {
      publish: input.publish,
      updateExisting: input.updateExisting,
      excludedCities: input.excludedCities,
    };
    const updated = await this.db.importBatch.updateMany({
      where: { id, status: 'DRAFT' },
      data: {
        status: 'RUNNING',
        mapping: mapping as Prisma.InputJsonValue,
        options,
        sourceNote: input.sourceNote,
        startedAt: new Date(),
      },
    });
    if (!updated.count) throw new ConflictException('This import has already started.');
    await this.audit.log({
      actorId: a.userId,
      action: 'import.started',
      entityType: 'import_batch',
      entityId: id,
      after: { ...options, sourceNote: input.sourceNote, rows: table.rows.length },
    });
    this.launch(id);
    return this.get(id);
  }

  /** Continues an import that stopped when the API restarted. Rows already done are kept. */
  async resume(a: AuthContext, id: string) {
    const batch = await this.load(id);
    if (batch.status !== 'RUNNING' || this.running.has(id))
      throw new ConflictException('This import is not waiting to be resumed.');
    await this.audit.log({
      actorId: a.userId,
      action: 'import.resumed',
      entityType: 'import_batch',
      entityId: id,
    });
    this.launch(id);
    return this.get(id);
  }

  async cancel(a: AuthContext, id: string) {
    const batch = await this.load(id);
    if (batch.status === 'DRAFT') {
      await this.db.$transaction([
        this.db.importUpload.deleteMany({ where: { batchId: id } }),
        this.db.importBatch.update({
          where: { id },
          data: { status: 'CANCELLED', finishedAt: new Date() },
        }),
      ]);
    } else if (batch.status === 'RUNNING') {
      const job = this.running.get(id);
      if (job) job.cancel = true;
      else
        await this.db.$transaction([
          this.db.importUpload.deleteMany({ where: { batchId: id } }),
          this.db.importBatch.update({
            where: { id },
            data: { status: 'CANCELLED', finishedAt: new Date() },
          }),
        ]);
    } else throw new ConflictException('This import has already finished.');
    await this.audit.log({
      actorId: a.userId,
      action: 'import.cancelled',
      entityType: 'import_batch',
      entityId: id,
    });
    return { ok: true };
  }

  private launch(id: string) {
    const job = { cancel: false };
    this.running.set(id, job);
    this.run(id, job)
      .catch(async (err: unknown) => {
        this.log.error(`Import ${id} failed`, err instanceof Error ? err.stack : String(err));
        await this.db.importBatch
          .update({
            where: { id },
            data: {
              status: 'FAILED',
              finishedAt: new Date(),
              error: err instanceof Error ? err.message.slice(0, 500) : 'Import failed',
            },
          })
          .catch(() => undefined);
      })
      .finally(() => this.running.delete(id));
  }

  /** The import itself. Exposed for tests; the API calls it through `launch`. */
  async run(id: string, job: { cancel: boolean } = { cancel: false }) {
    const batch = await this.load(id);
    const table = await this.tableOf(batch);
    const mapping = (batch.mapping ?? {}) as ColumnMapping;
    const options = (batch.options ?? {}) as {
      publish?: boolean;
      updateExisting?: boolean;
      excludedCities?: string[];
    };
    const kind = guessSourceKind(table.headers);
    const engine = await ImportEngine.create(this.db, {
      dryRun: false,
      publish: options.publish ?? true,
      updateExisting: options.updateExisting ?? false,
      collectedAt: batch.startedAt,
      dataSourceId: batch.dataSourceId,
      excludedCities: new Set(options.excludedCities ?? []),
      sourceLabel: batch.fileName,
    });
    engine.batchId = id;

    const done = new Set(
      (
        await this.db.importRow.findMany({ where: { batchId: id }, select: { rowNumber: true } })
      ).map((r) => r.rowNumber),
    );
    const report: FileReport =
      (batch.stats as FileReport | null) ??
      emptyReport(batch.fileName, 'mapped', table.rows.length);
    let processed = done.size;

    for (const row of table.rows) {
      if (job.cancel) break;
      if (done.has(row.rowNumber)) continue;
      const mapped = applyMapping(row.record, mapping, kind);
      const r: RowResult = await engine.process(mapped);
      addToReport(report, r);
      await saveImportRow(
        this.db,
        id,
        row.rowNumber,
        stripBlocked(row.record),
        r,
        mapped.listing.externalRef,
      );
      processed++;
      if (processed % 20 === 0)
        await this.db.importBatch.update({
          where: { id },
          data: { processedRows: processed, stats: report as unknown as Prisma.InputJsonValue },
        });
    }

    // The upload may hold contact details beyond what was imported: keep it no longer than needed.
    await this.db.$transaction([
      this.db.importUpload.deleteMany({ where: { batchId: id } }),
      this.db.importBatch.update({
        where: { id },
        data: {
          status: job.cancel ? 'CANCELLED' : 'COMPLETED',
          processedRows: processed,
          finishedAt: new Date(),
          stats: report as unknown as Prisma.InputJsonValue,
        },
      }),
    ]);
    await this.audit.log({
      action: job.cancel ? 'import.stopped' : 'import.completed',
      entityType: 'import_batch',
      entityId: id,
      after: { processed, outcomes: report.outcomes },
    });
  }

  // ─────────────────────────────── History ───────────────────────────────

  async list() {
    const rows = await this.db.importBatch.findMany({
      where: {
        dryRun: false,
        NOT: { status: 'DRAFT', startedAt: { lt: new Date(Date.now() - 86_400_000) } },
      },
      orderBy: { startedAt: 'desc' },
      take: LIST_LIMIT,
      include: {
        dataSource: { select: { name: true, code: true } },
        createdBy: { select: { fullName: true, email: true } },
      },
    });
    return rows.map((b) => ({
      id: b.id,
      fileName: b.fileName,
      channel: b.channel,
      status: b.status,
      active: this.running.has(b.id),
      rowCount: b.rowCount,
      processedRows: b.status === 'COMPLETED' && b.channel === 'CLI' ? b.rowCount : b.processedRows,
      outcomes: (b.stats as FileReport | null)?.outcomes ?? null,
      created: (b.stats as FileReport | null)?.created ?? null,
      options: b.options,
      sourceNote: b.sourceNote,
      dataSource: b.dataSource.name,
      importedBy: b.createdBy?.fullName ?? b.createdBy?.email ?? b.importedBy,
      startedAt: b.startedAt,
      finishedAt: b.finishedAt,
      error: b.error,
    }));
  }

  async rows(id: string, outcome: string | undefined, page: number) {
    const batch = await this.db.importBatch.findUnique({ where: { id }, select: { id: true } });
    if (!batch) throw new NotFoundException('Import not found.');
    const where: Prisma.ImportRowWhereInput = {
      batchId: id,
      ...(outcome ? { outcome: outcome as Prisma.EnumImportRowOutcomeFilter['equals'] } : {}),
    };
    const [total, rows] = await Promise.all([
      this.db.importRow.count({ where }),
      this.db.importRow.findMany({
        where,
        orderBy: { rowNumber: 'asc' },
        skip: (page - 1) * 100,
        take: 100,
        select: {
          rowNumber: true,
          outcome: true,
          skipReason: true,
          normalized: true,
          previous: true,
          institution: { select: { name: true, slug: true, type: true } },
          professional: { select: { fullName: true, slug: true } },
        },
      }),
    ]);
    return { total, page, pageSize: 100, rows };
  }

  // ─────────────────────────────── Google Sheet ───────────────────────────────

  async getSheet() {
    const s = await this.db.systemSetting.findUnique({ where: { key: SHEET_SETTING } });
    return (s?.value as { url: string; lastSyncedAt?: string } | undefined) ?? null;
  }

  async saveSheet(a: AuthContext, url: string | null) {
    if (!url) {
      await this.db.systemSetting.deleteMany({ where: { key: SHEET_SETTING } });
    } else {
      sheetExportUrl(url); // validates
      await this.db.systemSetting.upsert({
        where: { key: SHEET_SETTING },
        update: { value: { url }, updatedById: a.userId },
        create: { key: SHEET_SETTING, value: { url }, updatedById: a.userId },
      });
    }
    await this.audit.log({
      actorId: a.userId,
      action: 'import.sheet_linked',
      entityType: 'system_setting',
      entityId: SHEET_SETTING,
      after: { url },
    });
    return this.getSheet();
  }

  /** Reads the linked sheet as CSV and opens it in the wizard (staff still review and confirm). */
  async syncSheet(a: AuthContext) {
    const sheet = await this.getSheet();
    if (!sheet) throw new BadRequestException('Link a Google Sheet first.');
    let res: Response;
    try {
      res = await fetch(sheetExportUrl(sheet.url), {
        redirect: 'follow',
        signal: AbortSignal.timeout(20_000),
      });
    } catch {
      throw new BadRequestException('Could not reach Google Sheets. Try again in a minute.');
    }
    const type = res.headers.get('content-type') ?? '';
    if (!res.ok || !/text\/csv|text\/plain|application\/octet-stream/.test(type))
      throw new BadRequestException(
        'Google did not return the sheet. Share it as "Anyone with the link can view" and try again.',
      );
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length > IMPORT_MAX_BYTES)
      throw new BadRequestException('The sheet is larger than 20 MB.');
    const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const result = await this.upload(
      a,
      { buffer, originalname: `Google Sheet ${stamp}.csv`, size: buffer.length },
      'GOOGLE_SHEET',
    );
    await this.db.systemSetting.update({
      where: { key: SHEET_SETTING },
      data: {
        value: { url: sheet.url, lastSyncedAt: new Date().toISOString() },
        updatedById: a.userId,
      },
    });
    return result;
  }

  // ─────────────────────────────── All listings ───────────────────────────────

  async listings(q: string | undefined, kind: 'institutions' | 'professionals', page: number) {
    const take = 50;
    const skip = (page - 1) * take;
    if (kind === 'professionals') {
      const where: Prisma.ProfessionalWhereInput = {
        deletedAt: null,
        ...(q ? { fullName: { contains: q, mode: 'insensitive' } } : {}),
      };
      const [total, rows] = await Promise.all([
        this.db.professional.count({ where }),
        this.db.professional.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip,
          take,
          select: {
            id: true,
            slug: true,
            fullName: true,
            visibility: true,
            isClaimed: true,
            isSample: true,
            verificationLabel: true,
            createdAt: true,
            category: { select: { name: true } },
            specialties: {
              where: { isPrimary: true },
              select: { specialty: { select: { name: true } } },
            },
          },
        }),
      ]);
      return { total, page, pageSize: take, rows };
    }
    const where: Prisma.InstitutionWhereInput = {
      deletedAt: null,
      ...(q ? { name: { contains: q, mode: 'insensitive' } } : {}),
    };
    const [total, rows] = await Promise.all([
      this.db.institution.count({ where }),
      this.db.institution.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        select: {
          id: true,
          slug: true,
          name: true,
          type: true,
          visibility: true,
          isClaimed: true,
          isSample: true,
          verificationLabel: true,
          createdAt: true,
          branches: {
            where: { isMain: true },
            select: {
              phone: true,
              address: { select: { postalCode: true, city: { select: { name: true } } } },
            },
          },
        },
      }),
    ]);
    return { total, page, pageSize: take, rows };
  }
}

function previewRow(rowNumber: number, name: string | undefined, r: RowResult) {
  return {
    row: rowNumber,
    kind: r.kind,
    name:
      (r.normalized?.name as string | undefined) ??
      (r.normalized?.fullName as string | undefined) ??
      name ??
      '',
    type: r.type ?? null,
    city: r.city?.name ?? null,
    outcome: r.outcome,
    reason: r.skipReason ?? null,
    matched: r.match ? { name: r.match.name, via: r.match.via } : null,
    notes: r.notes ?? [],
  };
}

/** Builds the CSV export URL from a Sheets link. Only docs.google.com is ever contacted. */
export function sheetExportUrl(url: string): string {
  const m =
    /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([A-Za-z0-9_-]{20,100})(?:\/[^?#]*)?(?:[?#].*)?$/.exec(
      url.trim(),
    );
  if (!m)
    throw new BadRequestException(
      'Paste a Google Sheets link (https://docs.google.com/spreadsheets/d/…).',
    );
  const gid = /[#&?]gid=(\d{1,15})/.exec(url)?.[1] ?? '0';
  return `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv&gid=${gid}`;
}
