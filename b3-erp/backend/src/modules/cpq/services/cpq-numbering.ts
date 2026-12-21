import { BadRequestException } from '@nestjs/common';

/** How one CPQ document type is numbered (stored in cpq_settings.numberingSchemes). */
export interface NumberingScheme {
  /** Letters/digits in front, e.g. QT. */
  prefix: string;
  /** Between the parts: '-', '/', '.' or ''. */
  separator: string;
  /** Year part: 'YYYY', 'YY' or '' (none). A new year starts a new counter. */
  yearFormat: 'YYYY' | 'YY' | '';
  /** Adds the month; the counter then restarts every month. */
  includeMonth: boolean;
  /** Counter digits, zero padded. */
  sequenceLength: number;
}

export type NumberedDocument = 'quote' | 'proposal' | 'contract';
export type NumberingSchemes = Partial<Record<NumberedDocument, NumberingScheme>>;

export const DEFAULT_SCHEMES: Record<NumberedDocument, NumberingScheme> = {
  quote: {
    prefix: 'QT',
    separator: '-',
    yearFormat: 'YYYY',
    includeMonth: false,
    sequenceLength: 5,
  },
  proposal: {
    prefix: 'PR',
    separator: '-',
    yearFormat: 'YYYY',
    includeMonth: false,
    sequenceLength: 5,
  },
  contract: {
    prefix: 'CT',
    separator: '-',
    yearFormat: 'YYYY',
    includeMonth: false,
    sequenceLength: 5,
  },
};

const SEPARATORS = ['-', '/', '.', ''];

/** Validates and normalises schemes sent by a client. */
export function cleanSchemes(input: unknown): NumberingSchemes {
  if (input === null || input === undefined) return {};
  if (typeof input !== 'object')
    throw new BadRequestException('numberingSchemes must be an object');
  const out: NumberingSchemes = {};
  for (const doc of Object.keys(DEFAULT_SCHEMES) as NumberedDocument[]) {
    const raw = (input as Record<string, unknown>)[doc] as Partial<NumberingScheme> | undefined;
    if (!raw) continue;
    const prefix = String(raw.prefix ?? '')
      .trim()
      .toUpperCase();
    if (!/^[A-Z0-9]{1,8}$/.test(prefix))
      throw new BadRequestException(`${doc} prefix must be 1-8 letters or digits`);
    const separator = String(raw.separator ?? '-');
    if (!SEPARATORS.includes(separator))
      throw new BadRequestException(`${doc} separator must be one of - / . or empty`);
    const yearFormat = (raw.yearFormat ?? '') as NumberingScheme['yearFormat'];
    if (!['YYYY', 'YY', ''].includes(yearFormat))
      throw new BadRequestException(`${doc} year format must be YYYY, YY or empty`);
    const sequenceLength = Number(raw.sequenceLength);
    if (!Number.isInteger(sequenceLength) || sequenceLength < 3 || sequenceLength > 8) {
      throw new BadRequestException(`${doc} counter length must be 3 to 8 digits`);
    }
    const includeMonth = !!raw.includeMonth;
    if (includeMonth && !yearFormat)
      throw new BadRequestException(`${doc} month needs a year part`);
    out[doc] = { prefix, separator, yearFormat, includeMonth, sequenceLength };
  }
  return out;
}

/**
 * The nextDocumentNumber format for a scheme: everything before the counter
 * is the series prefix, so a new year or month starts a new counter.
 */
export function numberFormat(
  schemes: NumberingSchemes | null | undefined,
  doc: NumberedDocument,
  legacyPrefix?: string | null,
  now = new Date(),
): (counter: number) => string {
  const s = schemes?.[doc] ?? {
    ...DEFAULT_SCHEMES[doc],
    prefix: legacyPrefix?.trim() || DEFAULT_SCHEMES[doc].prefix,
  };
  const parts = [s.prefix];
  if (s.yearFormat)
    parts.push(
      s.yearFormat === 'YY' ? String(now.getFullYear()).slice(-2) : String(now.getFullYear()),
    );
  if (s.includeMonth) parts.push(String(now.getMonth() + 1).padStart(2, '0'));
  const head = parts.join(s.separator) + s.separator;
  return (n) => `${head}${String(n).padStart(s.sequenceLength, '0')}`;
}
