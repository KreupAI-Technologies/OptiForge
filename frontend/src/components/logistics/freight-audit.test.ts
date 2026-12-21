import { auditSummary, toAuditRecord } from './freight-audit';

const now = new Date(2026, 11, 19);
const rows = [
  { id: 'a', totalAmount: 1000, actualAmount: 1200, transportCompanyName: 'Blue', chargeType: 'Fuel Surcharge', invoiceNumber: 'B-1', invoiceDate: '2026-12-02' },
  { id: 'b', totalAmount: 1000, actualAmount: 1000.5, transportCompanyName: 'Blue', chargeType: 'Base Freight', invoiceDate: '2026-11-10', isApproved: true },
  { id: 'c', totalAmount: 500, actualAmount: 400, transportCompanyName: 'Red', chargeType: 'Fuel Surcharge', invoiceDate: '2026-11-11' },
  { id: 'd', totalAmount: 700, actualAmount: 0, transportCompanyName: 'Red', chargeType: 'Toll' },
  { id: 'e', totalAmount: 300, actualAmount: 450, serviceProviderName: 'Green', chargeType: 'Toll', invoiceDate: '2025-12-30' },
];

describe('freight audit', () => {
  const recs = rows.map(toAuditRecord);

  it('classifies each charge', () => {
    expect(recs.map((r) => [r.varianceType, r.status])).toEqual([
      ['Overbilled', 'Pending review'],
      ['Correct', 'Approved'],
      ['Underbilled', 'Pending review'],
      ['Not billed', 'Awaiting bill'],
      ['Overbilled', 'Pending review'],
    ]);
    expect(recs[3]).toMatchObject({ billed: null, variance: 0 });
    expect(recs[4].carrier).toBe('Green');
  });

  it('summarises discrepancies, overbilling and carrier accuracy', () => {
    const s = auditSummary(recs, now);
    expect(s).toMatchObject({ billedCount: 4, discrepancies: 3, overbilledAmount: 350, awaitingBill: 1, pendingReview: 3, accuracy: 25 });
    expect(s.avgVariancePct).toBe(Math.round((450 / 3050.5) * 1000) / 10);
    expect(s.topTypes).toEqual([{ type: 'Fuel Surcharge', count: 2 }, { type: 'Toll', count: 1 }]);
    expect(s.overbilled).toEqual({ thisMonth: 200, lastMonth: 0, yearToDate: 200 });
    expect(s.carrierAccuracy).toEqual([
      { carrier: 'Green', billed: 1, accuracy: 0 },
      { carrier: 'Red', billed: 1, accuracy: 0 },
      { carrier: 'Blue', billed: 2, accuracy: 50 },
    ]);
  });
});
