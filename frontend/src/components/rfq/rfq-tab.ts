import type { ProcurementRFQ, VendorQuote } from '@/services/procurement-rfq.service';
import { companyCurrency } from '@/lib/currency';

/** Every RFQ advanced-features tab gets the company's RFQs from the page. */
export interface RfqTabProps {
  rfqs: ProcurementRFQ[];
  reload: () => void;
}

export const money = (n: number, currency = companyCurrency()) =>
  new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }).format(
    Number.isFinite(n) ? n : 0,
  );

export const when = (iso?: string) => (iso ? new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

export interface ItemBids {
  itemCode: string;
  itemName: string;
  quantity: number;
  unit: string;
  bids: { vendorName: string; unitPrice: number; leadTimeDays: number; totalPrice: number }[];
}

/** Per RFQ line, each vendor's quoted unit price, lead time and line total. */
export function bidsByItem(rfq: ProcurementRFQ): ItemBids[] {
  const quotes: VendorQuote[] = (rfq.quotes ?? []).filter((q) => q.status !== 'Pending' && q.status !== 'Rejected');
  return (rfq.items ?? []).map((item) => ({
    itemCode: item.itemCode,
    itemName: item.itemName,
    quantity: item.quantity,
    unit: item.unit,
    bids: quotes.flatMap((q) =>
      (q.items ?? [])
        .filter((qi) => qi.rfqItemId === item.id || (!!qi.itemCode && qi.itemCode === item.itemCode))
        .slice(0, 1)
        .map((qi) => ({
          vendorName: q.vendorName,
          unitPrice: Number(qi.unitPrice) || 0,
          leadTimeDays: Number(qi.leadTimeDays) || 0,
          totalPrice: Number(qi.totalPrice) || 0,
        })),
    ),
  }));
}

export interface RfqEvent {
  at: string;
  rfqNumber: string;
  action: string;
  detail: string;
}

/** The RFQ's history from the dates it records: sent, quotes in, evaluations, award, PO. */
export function rfqEvents(rfqs: ProcurementRFQ[]): RfqEvent[] {
  const out: RfqEvent[] = [];
  for (const r of rfqs) {
    if (r.createdDate) out.push({ at: r.createdDate, rfqNumber: r.rfqNumber, action: 'Created', detail: `${r.title} by ${r.requestedByName || '—'}` });
    for (const v of r.invitedVendors ?? []) {
      if (v.sentAt) out.push({ at: v.sentAt, rfqNumber: r.rfqNumber, action: 'Sent to vendor', detail: v.vendorName });
    }
    for (const q of r.quotes ?? []) {
      if (q.receivedAt) out.push({ at: q.receivedAt, rfqNumber: r.rfqNumber, action: 'Quote received', detail: `${q.vendorName}: ${money(q.totalAmount, q.currency || r.currency)}` });
      if (q.evaluatedAt) out.push({ at: q.evaluatedAt, rfqNumber: r.rfqNumber, action: 'Quote evaluated', detail: `${q.vendorName} scored ${q.evaluationScore ?? '—'}${q.evaluatedBy ? ` by ${q.evaluatedBy}` : ''}` });
    }
    if (r.awardedAt) out.push({ at: r.awardedAt, rfqNumber: r.rfqNumber, action: 'Awarded', detail: `${r.awardedVendorName ?? '—'}${r.awardedByName ? ` by ${r.awardedByName}` : ''}` });
    if (r.convertedToPONumber) out.push({ at: r.awardedAt ?? r.createdDate, rfqNumber: r.rfqNumber, action: 'Purchase order raised', detail: r.convertedToPONumber });
  }
  return out.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
