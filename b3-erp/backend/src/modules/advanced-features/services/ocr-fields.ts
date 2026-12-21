/**
 * Pulls the common header fields out of OCR'd business-document text
 * (invoices, purchase orders, receipts, delivery challans).
 *
 * Pure and deterministic: the OCR engine produces the text, this decides what
 * it says. A field is only reported when a labelled value is found in the
 * text; nothing is guessed or defaulted.
 */

export interface OcrField {
  name: string;
  label: string;
  value: string;
  /** The text line the value was read from, so a person can check it. */
  source: string;
}

export const OCR_DOC_TYPES = [
  'invoice',
  'purchase_order',
  'receipt',
  'delivery_challan',
  'other',
] as const;
export type OcrDocType = (typeof OCR_DOC_TYPES)[number];

/** Indian GSTIN: 2-digit state, PAN (5 letters, 4 digits, letter), entity, Z, check. */
const GSTIN = /\b(\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z])\b/g;
const PAN = /\b([A-Z]{5}\d{4}[A-Z])\b/;
const EMAIL = /\b([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/;
const DATE =
  /\b(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}|\d{4}-\d{2}-\d{2}|\d{1,2}[\s\-](?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*[\s\-,]+\d{2,4})\b/i;
const AMOUNT = /(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)(?!.*\d)/;
/** A document number: starts with a letter or digit, may hold - / . and digits. */
const DOC_NO = /([A-Z0-9][A-Z0-9\-\/.]{1,40})/i;

interface LabelRule {
  name: string;
  label: string;
  labels: RegExp;
  value: RegExp;
  docTypes?: OcrDocType[];
}

const NUMBER_SEP = '\\s*(?:no\\.?|number|num|#)\\s*[:.\\-]?\\s*';

const RULES: LabelRule[] = [
  {
    name: 'invoiceNumber',
    label: 'Invoice number',
    labels: new RegExp(`\\b(?:tax\\s+)?(?:invoice|bill)${NUMBER_SEP}`, 'i'),
    value: DOC_NO,
  },
  {
    name: 'poNumber',
    label: 'PO number',
    labels: new RegExp(`\\b(?:p\\.?\\s?o\\.?|purchase\\s+order|order)${NUMBER_SEP}`, 'i'),
    value: DOC_NO,
  },
  {
    name: 'challanNumber',
    label: 'Challan / DC number',
    labels: new RegExp(`\\b(?:delivery\\s+challan|challan|d\\.?\\s?c\\.?)${NUMBER_SEP}`, 'i'),
    value: DOC_NO,
  },
  {
    name: 'receiptNumber',
    label: 'Receipt number',
    labels: new RegExp(`\\breceipt${NUMBER_SEP}`, 'i'),
    value: DOC_NO,
  },
  {
    name: 'documentDate',
    label: 'Date',
    labels:
      /\b(?:invoice\s+date|bill\s+date|po\s+date|order\s+date|challan\s+date|receipt\s+date|dated|date)\s*[:.\-]?\s*/i,
    value: DATE,
  },
  {
    name: 'dueDate',
    label: 'Due date',
    labels: /\b(?:due\s+date|payment\s+due)\s*[:.\-]?\s*/i,
    value: DATE,
  },
  {
    name: 'totalAmount',
    label: 'Total amount',
    labels:
      /\b(?:grand\s+total|total\s+amount|invoice\s+total|amount\s+payable|net\s+payable|total\s+payable|balance\s+due|total)\b/i,
    value: AMOUNT,
  },
  {
    name: 'taxAmount',
    label: 'Tax amount',
    labels: /\b(?:total\s+tax|tax\s+amount|total\s+gst|igst|cgst|sgst)\b/i,
    value: AMOUNT,
  },
];

function cleanLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

/** Strips trailing punctuation OCR tends to glue on. */
function tidy(value: string): string {
  return value.replace(/[.,;:]+$/, '').trim();
}

/** Labels that outrank a bare "total" / "date" when several lines match. */
const PREFERRED: Record<string, RegExp> = {
  totalAmount:
    /grand\s+total|amount\s+payable|net\s+payable|total\s+payable|invoice\s+total|total\s+amount|balance\s+due/i,
  documentDate:
    /invoice\s+date|bill\s+date|po\s+date|order\s+date|challan\s+date|receipt\s+date|dated/i,
};

function findLabelled(lines: string[], rule: LabelRule): OcrField | null {
  let fallback: OcrField | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const m = rule.labels.exec(line);
    if (!m) continue;
    // "Sub total" is not the document total; "due date" is not the document date.
    if (rule.name === 'totalAmount' && /\bsub\s*-?\s*total\b/i.test(line)) continue;
    if (rule.name === 'documentDate' && /\bdue\s+date\b/i.test(line)) continue;
    const after = line.slice(m.index + m[0].length);
    // The value sits after the label, or alone on the next line.
    const candidates = [after, lines[i + 1] ?? ''];
    for (const c of candidates) {
      const v = rule.value.exec(c);
      if (!v) continue;
      const value = tidy(v[1]);
      if (!value || (rule.value === DOC_NO && !/\d/.test(value))) continue;
      const field: OcrField = { name: rule.name, label: rule.label, value, source: line };
      const preferred = PREFERRED[rule.name];
      if (!preferred || preferred.test(line)) return field;
      fallback = fallback ?? field;
      break;
    }
  }
  return fallback;
}

/**
 * Extracts the header fields that the text clearly states. Returns them in a
 * stable order; GSTINs are listed in the order they appear (supplier first on
 * most Indian invoices).
 */
export function extractOcrFields(text: string, _docType: string = 'other'): OcrField[] {
  const lines = cleanLines(text ?? '');
  const out: OcrField[] = [];

  for (const rule of RULES) {
    const f = findLabelled(lines, rule);
    if (f) out.push(f);
  }

  const seen = new Set<string>();
  const gstLines = lines.filter((l) => GSTIN.test(l.toUpperCase()));
  GSTIN.lastIndex = 0;
  for (const line of gstLines) {
    for (const m of line.toUpperCase().matchAll(GSTIN)) {
      if (seen.has(m[1])) continue;
      seen.add(m[1]);
      out.push({
        name: `gstin${seen.size}`,
        label: seen.size === 1 ? 'GSTIN' : `GSTIN ${seen.size}`,
        value: m[1],
        source: line,
      });
    }
  }

  if (seen.size === 0) {
    const panLine = lines.find((l) => /\bpan\b/i.test(l) && PAN.test(l.toUpperCase()));
    if (panLine) {
      out.push({
        name: 'pan',
        label: 'PAN',
        value: PAN.exec(panLine.toUpperCase())![1],
        source: panLine,
      });
    }
  }

  const emailLine = lines.find((l) => EMAIL.test(l));
  if (emailLine)
    out.push({
      name: 'email',
      label: 'Email',
      value: EMAIL.exec(emailLine)![1],
      source: emailLine,
    });

  return out;
}

/** Parses an extracted amount ("1,18,000.00") to a number, or null. */
export function parseOcrAmount(value: string | undefined | null): number | null {
  if (!value) return null;
  const n = Number(value.replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}
