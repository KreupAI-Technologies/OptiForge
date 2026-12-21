import {
  cycleTimes,
  runTrend,
} from '../../../src/modules/procurement/services/automation-insights';

const now = new Date('2026-12-19T00:00:00Z');
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);

describe('runTrend', () => {
  it('buckets scheduled runs by month and outcome, ignoring tests and old runs', () => {
    const t = runTrend(
      [
        { outcome: 'matched', startedAt: '2026-12-02T00:00:00Z', mode: 'schedule' },
        { outcome: 'no_match', startedAt: '2026-12-03T00:00:00Z', mode: 'schedule' },
        { outcome: 'failed', startedAt: '2026-11-03T00:00:00Z', mode: 'schedule' },
        { outcome: 'matched', startedAt: '2026-12-04T00:00:00Z', mode: 'test' },
        { outcome: 'matched', startedAt: '2025-01-01T00:00:00Z', mode: 'schedule' },
      ],
      now,
      3,
    );
    expect(t).toHaveLength(3);
    expect(t[2]).toMatchObject({ matched: 1, noMatch: 1, failed: 0 });
    expect(t[1]).toMatchObject({ failed: 1 });
    expect(t[0]).toMatchObject({ matched: 0, noMatch: 0, skipped: 0, failed: 0 });
  });
});

describe('cycleTimes', () => {
  it('averages each stage in the window it ended, using first receipt and invoice', () => {
    const out = cycleTimes(
      {
        pos: [
          { id: 'a', poDate: daysAgo(20), approvedAt: daysAgo(18) },
          { id: 'b', poDate: daysAgo(150), approvedAt: daysAgo(140) },
          { id: 'c', poDate: daysAgo(10), approvedAt: null },
        ],
        receipts: [
          { purchaseOrderId: 'a', grnDate: daysAgo(8) },
          { purchaseOrderId: 'a', grnDate: daysAgo(5) },
          { purchaseOrderId: 'b', grnDate: daysAgo(120) },
        ],
        invoices: [
          { purchaseOrderId: 'a', invoiceDate: daysAgo(6) },
          { purchaseOrderId: 'b', invoiceDate: daysAgo(125) },
        ],
      },
      now,
    );
    const [approval, receipt, invoicing] = out;
    expect(approval).toMatchObject({
      currentDays: 2,
      currentSamples: 1,
      previousDays: 10,
      previousSamples: 1,
    });
    expect(receipt).toMatchObject({ currentDays: 10, previousDays: 20 });
    // b's invoice predates its receipt: ignored.
    expect(invoicing).toMatchObject({
      currentDays: 2,
      currentSamples: 1,
      previousDays: null,
      previousSamples: 0,
    });
  });
});
