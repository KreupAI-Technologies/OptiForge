/**
 * Journal entry screen <-> /finance/journal-entries (CreateJournalEntryDto).
 * The API keys lines by account id and stores the date as journalDate and
 * the type as journalType; the screens work with account codes.
 */

export const JOURNAL_TYPES = ['Standard', 'Adjusting', 'Accrual', 'Closing', 'Reversing'] as const;

export interface JournalAccountRef {
  id: string;
  code: string;
  name: string;
}

export interface JournalFormLine {
  id: string;
  lineNumber: number;
  accountCode: string;
  accountName: string;
  description: string;
  debitAmount: number;
  creditAmount: number;
  costCenter?: string;
}

const SOURCE_PREFIX = 'Source document: ';

/** Notes are stored with an optional "Source document: X" line; split it back out. */
export function splitJournalNotes(notes: unknown): { notes: string; sourceDocument: string } {
  const lines = String(notes ?? '').split('\n');
  const src = lines.find((l) => l.startsWith(SOURCE_PREFIX));
  return {
    notes: lines.filter((l) => l !== src).join('\n').trim(),
    sourceDocument: src ? src.slice(SOURCE_PREFIX.length).trim() : '',
  };
}

export function joinJournalNotes(notes: string, sourceDocument: string): string | undefined {
  const text = [notes.trim(), sourceDocument.trim() ? `${SOURCE_PREFIX}${sourceDocument.trim()}` : '']
    .filter(Boolean)
    .join('\n');
  return text || undefined;
}

/** API lines (accountId) -> screen lines (accountCode/accountName). */
export function journalLinesFromApi(rawLines: unknown, accounts: JournalAccountRef[]): JournalFormLine[] {
  const byId = new Map(accounts.map((a) => [a.id, a]));
  return (Array.isArray(rawLines) ? rawLines : [])
    .slice()
    .sort((a: any, b: any) => Number(a?.lineNumber ?? 0) - Number(b?.lineNumber ?? 0))
    .map((l: any, i: number) => {
      const acct = byId.get(String(l?.accountId ?? ''));
      return {
        id: String(l?.id ?? `JL-${i + 1}`),
        lineNumber: i + 1,
        accountCode: String(l?.accountCode ?? acct?.code ?? ''),
        accountName: String(l?.accountName ?? acct?.name ?? ''),
        description: String(l?.description ?? ''),
        debitAmount: Number(l?.debitAmount ?? 0) || 0,
        creditAmount: Number(l?.creditAmount ?? 0) || 0,
        costCenter: l?.costCenter ?? undefined,
      };
    });
}

/** Screen lines -> API lines. Throws when a line's account is not in the list. */
export function journalLinesToApi(lines: JournalFormLine[], accounts: JournalAccountRef[], fallbackDescription: string) {
  const byCode = new Map(accounts.map((a) => [a.code, a]));
  return lines.map((line, index) => {
    const acct = byCode.get(line.accountCode);
    if (!acct) throw new Error(`Line ${index + 1} needs an account from the chart of accounts`);
    return {
      lineNumber: index + 1,
      accountId: acct.id,
      description: line.description || fallbackDescription,
      debitAmount: Number(line.debitAmount) || 0,
      creditAmount: Number(line.creditAmount) || 0,
      costCenter: line.costCenter || undefined,
    };
  });
}

/** The open accounting period that covers a date (YYYY-MM-DD). */
export function openPeriodFor(periods: any[], date: string): any | undefined {
  return (periods || []).find(
    (p: any) =>
      String(p?.status).toLowerCase() === 'open' &&
      String(p?.startDate).slice(0, 10) <= date &&
      date <= String(p?.endDate).slice(0, 10),
  );
}
