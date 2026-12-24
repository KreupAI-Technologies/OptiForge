import { companyCurrency } from '../../../common/tenancy';
/**
 * One row per quote in a version chain (a quote revised into new versions via
 * POST /cpq/quotes/:id/version). Each version is its own quote, linked to the
 * one it was made from by parentQuoteId; the QuoteVersion record of the parent
 * holds the change note.
 */
export interface VersionQuote {
  id: string;
  quoteNumber: string;
  version: number;
  parentQuoteId?: string | null;
  customerName?: string | null;
  totalAmount: number | string;
  status: string;
  createdBy?: string | null;
  createdAt: Date | string;
  discountPercentage?: number | string | null;
  currency?: string | null;
  validityDays?: number | null;
  paymentTerms?: string | null;
  deliveryTerms?: string | null;
}

export interface VersionNote {
  quoteId: string;
  changeDescription?: string | null;
}

export interface QuoteVersionRow {
  id: string;
  quoteId: string;
  /** Number of the chain's first quote, so all versions group together. */
  quoteNumber: string;
  versionQuoteNumber: string;
  version: string;
  customerName: string | null;
  value: number;
  changes: string[];
  changeType: 'price-increase' | 'price-decrease' | 'terms-updated';
  createdBy: string | null;
  createdDate: string;
  status: 'draft' | 'sent' | 'current' | 'superseded';
  /** The quote's own status (draft, sent, accepted...). */
  quoteStatus: string;
  discountPercentage: number;
  currency: string;
  validityDays: number | null;
  paymentTerms: string | null;
  deliveryTerms: string | null;
  itemCount: number;
}

export function versionRows(
  quotes: VersionQuote[],
  notes: VersionNote[],
  itemCounts: Map<string, number> = new Map(),
): QuoteVersionRow[] {
  const byId = new Map(quotes.map((q) => [q.id, q]));
  const hasChild = new Set(
    quotes.filter((q) => q.parentQuoteId && byId.has(q.parentQuoteId)).map((q) => q.parentQuoteId!),
  );
  const root = (q: VersionQuote): VersionQuote => {
    const seen = new Set<string>();
    let cur = q;
    while (cur.parentQuoteId && byId.has(cur.parentQuoteId) && !seen.has(cur.id)) {
      seen.add(cur.id);
      cur = byId.get(cur.parentQuoteId)!;
    }
    return cur;
  };
  const noteFor = new Map<string, string>();
  for (const n of notes) if (n.changeDescription) noteFor.set(n.quoteId, n.changeDescription);

  const rows: QuoteVersionRow[] = [];
  for (const q of quotes) {
    const inChain = hasChild.has(q.id) || (q.parentQuoteId && byId.has(q.parentQuoteId));
    if (!inChain) continue;
    const parent = q.parentQuoteId ? byId.get(q.parentQuoteId) : undefined;
    const value = Number(q.totalAmount) || 0;
    const before = parent ? Number(parent.totalAmount) || 0 : value;
    const note = parent ? noteFor.get(parent.id) : undefined;
    const status = String(q.status).toLowerCase();
    rows.push({
      id: q.id,
      quoteId: q.id,
      quoteNumber: root(q).quoteNumber,
      versionQuoteNumber: q.quoteNumber,
      version: `v${q.version}`,
      customerName: q.customerName ?? null,
      value,
      changes: parent ? [note || `Revised from ${parent.quoteNumber}`] : ['First version'],
      changeType:
        value > before ? 'price-increase' : value < before ? 'price-decrease' : 'terms-updated',
      createdBy: q.createdBy ?? null,
      createdDate: new Date(q.createdAt).toISOString(),
      status: hasChild.has(q.id)
        ? 'superseded'
        : status === 'draft'
          ? 'draft'
          : status === 'sent'
            ? 'sent'
            : 'current',
      quoteStatus: q.status,
      discountPercentage: Number(q.discountPercentage) || 0,
      currency: q.currency || companyCurrency(),
      validityDays: q.validityDays ?? null,
      paymentTerms: q.paymentTerms ?? null,
      deliveryTerms: q.deliveryTerms ?? null,
      itemCount: itemCounts.get(q.id) ?? 0,
    });
  }
  return rows.sort(
    (a, b) =>
      a.quoteNumber.localeCompare(b.quoteNumber) ||
      a.version.localeCompare(b.version, undefined, { numeric: true }),
  );
}
