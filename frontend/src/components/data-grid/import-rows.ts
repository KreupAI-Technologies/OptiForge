import { parseDate, parseNumber } from './values';

export type ImportFieldKind = 'text' | 'number' | 'date' | 'yesno' | 'choice';

export interface ImportField {
  key: string;
  label: string;
  required?: boolean;
  kind?: ImportFieldKind;
  /** For kind 'choice': the values the server takes. */
  choices?: readonly string[];
  /** Other headings this column often has. */
  aliases?: readonly string[];
  /** Shown in the template file. */
  example?: string;
}

export type ImportRecord = Record<string, string | number | boolean>;

export interface Importer {
  /** What a row is, in the plural: "customers". */
  noun: string;
  fields: readonly ImportField[];
  /** Saves one record. Rejects with the server's reason. */
  create: (record: ImportRecord) => Promise<unknown>;
}

export interface CheckedRow {
  /** Row number in the file, counting the heading as 1. */
  line: number;
  record: ImportRecord;
  problems: string[];
}

export const MAX_IMPORT_ROWS = 2000;

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** For each field, the file heading that fits it best (or ''). A heading is used once. */
export function matchHeadings(fields: readonly ImportField[], headings: string[]): Record<string, string> {
  const free = new Set(headings);
  const out: Record<string, string> = {};
  const take = (field: ImportField, test: (h: string) => boolean) => {
    if (out[field.key]) return;
    const hit = headings.find((h) => free.has(h) && test(plain(h)));
    if (hit) {
      out[field.key] = hit;
      free.delete(hit);
    }
  };
  const names = (f: ImportField) => [f.label, f.key, ...(f.aliases ?? [])].map(plain);
  fields.forEach((f) => take(f, (h) => names(f).includes(h)));
  fields.forEach((f) => take(f, (h) => names(f).some((n) => n.length > 3 && h.length > 3 && (h.includes(n) || n.includes(h)))));
  fields.forEach((f) => (out[f.key] ??= ''));
  return out;
}

function convert(field: ImportField, raw: unknown): { value?: string | number | boolean; problem?: string } {
  if (raw instanceof Date) {
    const day = Number.isNaN(raw.getTime()) ? '' : raw.toISOString().slice(0, 10);
    return day ? { value: day } : { problem: `${field.label} is not a date` };
  }
  const text = raw === null || raw === undefined ? '' : String(raw).trim();
  if (text === '') return field.required ? { problem: `${field.label} is missing` } : {};
  switch (field.kind) {
    case 'number': {
      const n = typeof raw === 'number' ? raw : parseNumber(text);
      return n === null ? { problem: `${field.label}: "${text}" is not a number` } : { value: n };
    }
    case 'date': {
      const d = parseDate(text);
      return d ? { value: d.slice(0, 10) } : { problem: `${field.label}: "${text}" is not a date` };
    }
    case 'yesno':
      if (/^(yes|y|true|1|active)$/i.test(text)) return { value: true };
      if (/^(no|n|false|0|inactive)$/i.test(text)) return { value: false };
      return { problem: `${field.label}: use yes or no` };
    case 'choice': {
      const hit = field.choices?.find((c) => plain(c) === plain(text));
      return hit ? { value: hit } : { problem: `${field.label}: "${text}" is not one of ${field.choices?.join(', ')}` };
    }
    default:
      return { value: text };
  }
}

export function checkRows(
  fields: readonly ImportField[],
  mapping: Record<string, string>,
  rows: Record<string, unknown>[],
): CheckedRow[] {
  return rows.map((row, i) => {
    const record: ImportRecord = {};
    const problems: string[] = [];
    for (const field of fields) {
      const { value, problem } = convert(field, mapping[field.key] ? row[mapping[field.key]] : undefined);
      if (problem) problems.push(problem);
      if (value !== undefined) record[field.key] = value;
    }
    return { line: i + 2, record, problems };
  });
}
