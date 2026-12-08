/**
 * Readers for the listing exports DoctorDM has received so far. Each turns a file into
 * `{ raw, listing }` pairs: `raw` is the untouched row (stored privately for audit) and
 * `listing` is the subset of fields the normaliser reads. Ratings, review counts, images,
 * opening-hours strings and email columns are deliberately not mapped into `listing`.
 */
import { parse } from 'csv-parse/sync';
import ExcelJS from 'exceljs';
import { readFile } from 'node:fs/promises';
import type { RawListing } from './normalize';

export interface SourceRow {
  rowNumber: number;
  raw: Record<string, string | number | null>;
  listing: RawListing;
}

export type SourceFormat = 'google-maps-csv' | 'bing-maps-xlsx';

const GOOGLE_COLUMNS = ['Keyword', 'Company name', 'Address'];
const BING_COLUMNS = ['ID', 'Name', 'Address', 'Bing Maps URL', 'Category'];

function str(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'object' && 'text' in (v as object))
    return String((v as { text: unknown }).text);
  if (typeof v === 'object' && 'hyperlink' in (v as object))
    return String((v as { hyperlink: unknown }).hyperlink);
  return String(v).trim();
}

/**
 * Google CIDs are 64-bit integers. When a CSV has been opened and saved in Excel they turn into
 * "9.203E+18", which has lost digits and cannot identify a place. Those are dropped.
 */
export function googleCidRef(cid: string): string | undefined {
  const c = cid.trim();
  return /^\d{5,20}$/.test(c) ? `google-cid:${c}` : undefined;
}

export async function readGoogleMapsCsv(path: string): Promise<SourceRow[]> {
  const text = await readFile(path, 'utf8');
  const records = parse(text, {
    columns: true,
    bom: true,
    skip_empty_lines: true,
    relax_column_count: true,
    trim: true,
  }) as Record<string, string>[];
  if (!records[0] || !GOOGLE_COLUMNS.every((c) => c in records[0]!)) {
    throw new Error(
      `${path}: not a Google Maps listing export (needs columns ${GOOGLE_COLUMNS.join(', ')})`,
    );
  }
  return records.map((r, i) => ({
    rowNumber: i + 2,
    raw: r,
    listing: {
      category: r['Keyword'] ?? '',
      name: r['Company name'] ?? '',
      address: r['Address'] ?? '',
      city: r['City'] || undefined,
      state: r['State'] || undefined,
      postalCode: r['Pincode'] || undefined,
      phone: r['Phone'] || undefined,
      website: r['Website'] || undefined,
      externalRef: googleCidRef(r['Cid'] ?? ''),
    },
  }));
}

export async function readBingMapsXlsx(path: string): Promise<SourceRow[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(path);
  const ws = wb.worksheets[0];
  if (!ws) throw new Error(`${path}: workbook has no sheets`);
  const header = (ws.getRow(1).values as unknown[]).slice(1).map(str);
  if (!BING_COLUMNS.every((c) => header.includes(c))) {
    throw new Error(
      `${path}: not a Bing Maps listing export (needs columns ${BING_COLUMNS.join(', ')})`,
    );
  }
  const rows: SourceRow[] = [];
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const values = (row.values as unknown[]).slice(1);
    const r: Record<string, string | number | null> = {};
    header.forEach((h, i) => {
      const v = values[i];
      r[h] = typeof v === 'number' ? v : str(v) || null;
    });
    const lat = typeof r['Latitude'] === 'number' ? r['Latitude'] : Number(r['Latitude']);
    const lng = typeof r['Longitude'] === 'number' ? r['Longitude'] : Number(r['Longitude']);
    const id = str(r['ID']);
    rows.push({
      rowNumber: n,
      raw: r,
      listing: {
        category: str(r['Category']),
        name: str(r['Name']),
        address: str(r['Address']),
        phone: str(r['Phone']) || undefined,
        website: str(r['Website']) || undefined,
        latitude: Number.isFinite(lat) ? lat : undefined,
        longitude: Number.isFinite(lng) ? lng : undefined,
        externalRef: id ? `bing-${id.replace(/^ypid:/, 'ypid:')}` : undefined,
      },
    });
  });
  return rows;
}

export function detectFormat(path: string): SourceFormat {
  if (/\.xlsx$/i.test(path)) return 'bing-maps-xlsx';
  if (/\.csv$/i.test(path)) return 'google-maps-csv';
  throw new Error(`${path}: unsupported file type (expected .csv or .xlsx)`);
}

export function readSource(path: string, format = detectFormat(path)): Promise<SourceRow[]> {
  return format === 'bing-maps-xlsx' ? readBingMapsXlsx(path) : readGoogleMapsCsv(path);
}

export interface Table {
  headers: string[];
  rows: { rowNumber: number; record: Record<string, string | number | null> }[];
}

/** Any CSV or XLSX (first sheet) as headers + rows, for the admin wizard's column mapping. */
export async function readTable(bytes: Buffer, fileName: string): Promise<Table> {
  if (/\.xlsx$/i.test(fileName)) {
    const wb = new ExcelJS.Workbook();
    // ExcelJS's Buffer type predates Node's generic Buffer<ArrayBuffer>.
    await wb.xlsx.load(bytes as unknown as ArrayBuffer);
    const ws = wb.worksheets[0];
    if (!ws) throw new Error('The workbook has no sheets.');
    const headers = (ws.getRow(1).values as unknown[]).slice(1).map(str);
    const rows: Table['rows'] = [];
    ws.eachRow((row, n) => {
      if (n === 1) return;
      const values = (row.values as unknown[]).slice(1);
      const record: Record<string, string | number | null> = {};
      headers.forEach((h, i) => {
        const v = values[i];
        record[h] = typeof v === 'number' ? v : str(v) || null;
      });
      rows.push({ rowNumber: n, record });
    });
    return { headers: headers.filter(Boolean), rows };
  }
  if (!/\.(csv|txt)$/i.test(fileName)) throw new Error('Upload a .csv or .xlsx file.');
  const lines = parse(bytes.toString('utf8'), {
    bom: true,
    skip_empty_lines: true,
    relax_column_count: true,
    trim: true,
  }) as string[][];
  const headers = (lines[0] ?? []).map((h) => h.trim());
  const records = lines
    .slice(1)
    .map((cells) => Object.fromEntries(headers.map((h, i) => [h, cells[i] ?? ''])));
  return { headers, rows: records.map((record, i) => ({ rowNumber: i + 2, record })) };
}
