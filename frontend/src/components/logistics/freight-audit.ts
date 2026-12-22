/**
 * Freight audit from freight charges: each charge has the amount we expect
 * (totalAmount, from the rate) and, once the carrier's invoice is recorded,
 * what they billed (actualAmount). Variance = billed - expected; positive is
 * an overbill. A bill within ₹1 of the expected amount counts as accurate.
 */
export const TOLERANCE = 1;

export interface AuditRecord {
  id: string;
  reference: string;
  invoiceNo: string;
  invoiceDate: string | null;
  carrier: string;
  shipmentId: string;
  chargeType: string;
  expected: number;
  billed: number | null;
  variance: number;
  varianceType: 'Not billed' | 'Correct' | 'Overbilled' | 'Underbilled';
  status: 'Awaiting bill' | 'Pending review' | 'Approved';
  approvedBy: string | null;
  createdAt: string;
}

const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export function toAuditRecord(r: any): AuditRecord {
  const expected = num(r.totalAmount);
  const billed = num(r.actualAmount) > 0 ? num(r.actualAmount) : null;
  const variance = billed === null ? 0 : Math.round((billed - expected) * 100) / 100;
  const varianceType =
    billed === null ? 'Not billed' : Math.abs(variance) <= TOLERANCE ? 'Correct' : variance > 0 ? 'Overbilled' : 'Underbilled';
  return {
    id: String(r.id),
    reference: r.referenceNumber || String(r.id).slice(0, 8),
    invoiceNo: r.invoiceNumber || '',
    invoiceDate: r.invoiceDate ? String(r.invoiceDate) : null,
    carrier: r.transportCompanyName || r.serviceProviderName || 'Unknown carrier',
    shipmentId: r.shipmentId || '',
    chargeType: r.chargeType || 'Other',
    expected,
    billed,
    variance,
    varianceType,
    status: r.isApproved ? 'Approved' : billed === null ? 'Awaiting bill' : 'Pending review',
    approvedBy: r.approvedBy ?? null,
    createdAt: String(r.createdAt ?? ''),
  };
}

const monthKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}`;

export function auditSummary(records: AuditRecord[], now = new Date()) {
  const billed = records.filter((r) => r.billed !== null);
  const off = billed.filter((r) => Math.abs(r.variance) > TOLERANCE);
  const over = off.filter((r) => r.variance > 0);
  const billedTotal = billed.reduce((s, r) => s + (r.billed ?? 0), 0);
  const absVariance = off.reduce((s, r) => s + Math.abs(r.variance), 0);

  const thisMonth = monthKey(now);
  const lastMonth = monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const overIn = (pred: (d: Date) => boolean) =>
    over.filter((r) => pred(new Date(r.invoiceDate ?? r.createdAt))).reduce((s, r) => s + r.variance, 0);

  const byType = new Map<string, number>();
  for (const r of off) byType.set(r.chargeType, (byType.get(r.chargeType) ?? 0) + 1);

  const carriers = new Map<string, { billed: number; accurate: number }>();
  for (const r of billed) {
    const c = carriers.get(r.carrier) ?? { billed: 0, accurate: 0 };
    c.billed += 1;
    if (Math.abs(r.variance) <= TOLERANCE) c.accurate += 1;
    carriers.set(r.carrier, c);
  }

  return {
    billedCount: billed.length,
    discrepancies: off.length,
    overbilledAmount: over.reduce((s, r) => s + r.variance, 0),
    awaitingBill: records.filter((r) => r.status === 'Awaiting bill').length,
    pendingReview: records.filter((r) => r.status === 'Pending review').length,
    accuracy: billed.length ? Math.round(((billed.length - off.length) / billed.length) * 1000) / 10 : null,
    avgVariancePct: billedTotal ? Math.round((absVariance / billedTotal) * 1000) / 10 : null,
    topTypes: [...byType.entries()]
      .map(([type, count]) => ({ type, count }))
      .sort((a, b) => b.count - a.count || (a.type ?? '').localeCompare(b.type ?? ''))
      .slice(0, 5),
    overbilled: {
      thisMonth: overIn((d) => monthKey(d) === thisMonth),
      lastMonth: overIn((d) => monthKey(d) === lastMonth),
      yearToDate: overIn((d) => d.getFullYear() === now.getFullYear()),
    },
    carrierAccuracy: [...carriers.entries()]
      .map(([carrier, c]) => ({ carrier, billed: c.billed, accuracy: Math.round((c.accurate / c.billed) * 1000) / 10 }))
      .sort((a, b) => a.accuracy - b.accuracy || (a.carrier ?? '').localeCompare(b.carrier ?? '')),
  };
}
