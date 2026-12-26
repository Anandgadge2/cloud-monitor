import Papa from 'papaparse';
import { rateCardItemSchema } from './validations';
import { z } from 'zod';

export type ValidatedRateCardItem = z.infer<typeof rateCardItemSchema>;

export interface CsvParseResult {
  items: ValidatedRateCardItem[];
  errors: Array<{ row: number; message: string }>;
}

const HEADER_ALIASES: Record<string, string> = {
  skucode: 'skuCode',
  sku_code: 'skuCode',
  sku: 'skuCode',
  servicecategory: 'serviceCategory',
  service_category: 'serviceCategory',
  category: 'serviceCategory',
  servicename: 'serviceName',
  service_name: 'serviceName',
  name: 'serviceName',
  unit: 'unit',
  unitofmeasure: 'unit',
  unit_of_measure: 'unit',
  unitrate: 'unitRate',
  unit_rate: 'unitRate',
  rate: 'unitRate',
  currency: 'currency',
  gstpercent: 'gstPercent',
  gst_percent: 'gstPercent',
  gst: 'gstPercent',
  gstrate: 'gstPercent',
};

function normalizeHeader(header: string): string {
  const cleaned = header.trim().toLowerCase().replace(/[\s-]+/g, '_');
  return HEADER_ALIASES[cleaned] ?? HEADER_ALIASES[cleaned.replace(/_/g, '')] ?? header.trim();
}

export function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '').replace(/[\r\n\t]+/g, ' ');
  const safe = /^\s*[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function toSafeCsv(
  headers: string[],
  rows: Array<Array<unknown>>
): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  return `\uFEFF${lines.join('\r\n')}`;
}

export function parseRateCardCsv(csvText: string): CsvParseResult {
  const parsed = Papa.parse<Record<string, unknown>>(csvText, {
    header: true,
    skipEmptyLines: true,
    transformHeader: normalizeHeader,
  });

  const items: ValidatedRateCardItem[] = [];
  const errors: Array<{ row: number; message: string }> = [];

  if (parsed.errors && parsed.errors.length > 0) {
    for (const err of parsed.errors) {
      errors.push({
        row: (err.row ?? 0) + 1,
        message: err.message,
      });
    }
  }

  parsed.data.forEach((rawRow, idx) => {
    const rowNumber = idx + 2; // 1-indexed header + row
    const candidate = {
      skuCode: String(rawRow.skuCode ?? '').trim(),
      serviceCategory: String(rawRow.serviceCategory ?? '').trim(),
      serviceName: String(rawRow.serviceName ?? '').trim(),
      unit: String(rawRow.unit ?? 'per month').trim() || 'per month',
      unitRate: String(rawRow.unitRate ?? '').trim(),
      currency: String(rawRow.currency ?? 'INR').trim() || 'INR',
      gstPercent: String(rawRow.gstPercent ?? '18.00').trim() || '18.00',
    };

    const validated = rateCardItemSchema.safeParse(candidate);
    if (!validated.success) {
      errors.push({
        row: rowNumber,
        message: validated.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
      });
      return;
    }

    items.push(validated.data);
  });

  return { items, errors };
}
