import apiClient from '@/lib/api-client';

export type TallyLedgerKind = 'account' | 'Customer' | 'Vendor';

export interface TallyLedgerPlan {
  name: string;
  group: string;
  kind: TallyLedgerKind;
  action: 'linked' | 'matched' | 'new';
  targetId: string | null;
  targetName: string;
  /** Net debit; negative when in credit. */
  opening: number;
  openingNote: string | null;
}

export interface TallyPreview {
  currency: string;
  openingDate: string;
  from: string | null;
  to: string | null;
  ledgers: TallyLedgerPlan[];
  openingDifference: number;
  vouchers: {
    found: number;
    ready: number;
    already: number;
    byType: { voucherType: string; count: number; amount: number }[];
    skipped: { reason: string; count: number }[];
    problemCount: number;
    problems: { voucher: string; reason: string }[];
  };
}

export interface TallyImportResult {
  ledgers: number;
  created: number;
  openings: number;
  posted: number;
  failed: { voucher: string; reason: string }[];
  remaining: number;
}

export interface TallyImportOptions {
  openingDate?: string;
  /** Tally ledger name to account id, or 'new'. */
  accounts?: Record<string, string>;
}

const send = async <T>(url: string, file: File, options: TallyImportOptions): Promise<T> => {
  const form = new FormData();
  form.append('file', file);
  if (options.openingDate) form.append('openingDate', options.openingDate);
  if (options.accounts && Object.keys(options.accounts).length) {
    form.append('accounts', JSON.stringify(options.accounts));
  }
  return (await apiClient.post<T>(url, form, { headers: { 'Content-Type': 'multipart/form-data' } })).data;
};

export const TallyService = {
  preview: (file: File, options: TallyImportOptions) => send<TallyPreview>('/finance/tally/preview', file, options),

  /** Sends the file until every voucher has been tried; `onProgress` gets the running total. */
  async importAll(
    file: File,
    options: TallyImportOptions,
    onProgress: (done: number, left: number) => void,
  ): Promise<TallyImportResult> {
    const total: TallyImportResult = { ledgers: 0, created: 0, openings: 0, posted: 0, failed: [], remaining: 0 };
    const refused = new Set<string>();
    let left = Infinity;
    for (;;) {
      const r = await send<TallyImportResult>('/finance/tally/approval/import', file, options);
      total.ledgers = r.ledgers;
      total.created += r.created;
      total.openings += r.openings;
      total.posted += r.posted;
      for (const f of r.failed) {
        if (refused.has(f.voucher)) continue;
        refused.add(f.voucher);
        total.failed.push(f);
      }
      total.remaining = r.remaining;
      onProgress(total.posted, r.remaining);
      // A batch in which nothing went in would only repeat itself.
      if (r.remaining === 0 || r.posted === 0 || r.remaining >= left) return total;
      left = r.remaining;
    }
  },

  export: async (what: 'masters' | 'vouchers', range: { startDate: string; endDate: string }): Promise<Blob> =>
    (await apiClient.get<Blob>(`/finance/tally/export/${what}`, { params: range, responseType: 'blob' })).data,
};
