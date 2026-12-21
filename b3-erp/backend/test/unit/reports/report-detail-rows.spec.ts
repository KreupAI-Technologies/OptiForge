import {
  DETAIL_ROW_REPORTS,
  ageBucket,
  attendanceGroups,
  npsCategory,
  reconciliationProof,
  projectGroups,
  reviewGroups,
  movementType,
  oeeFactors,
  purchaseOrderGroups,
  stockClass,
  stockStatus,
  workOrderGroups,
} from '../../../src/modules/reports/services/report-detail-rows';

describe('report drill-down rows', () => {
  it('stock status matches the stock KPI rule', () => {
    expect(stockStatus(0, 10, false)).toBe('Out of Stock');
    expect(stockStatus(5, 10, false)).toBe('Low Stock');
    expect(stockStatus(5, 0, true)).toBe('Low Stock');
    expect(stockStatus(50, 10, true)).toBe('In Stock');
  });

  it('classes items by type and buckets age', () => {
    expect(stockClass('Raw Material')).toBe('Raw Materials');
    expect(stockClass('Semi-Finished')).toBe('WIP');
    expect(stockClass('Finished Good')).toBe('Finished Goods');
    expect(stockClass(null)).toBe('Other');
    expect([0, 30, 31, 90, 91, 181].map(ageBucket)).toEqual([
      '0-30 Days',
      '0-30 Days',
      '31-90 Days',
      '31-90 Days',
      '91-180 Days',
      '180+ Days',
    ]);
    expect([movementType('In'), movementType('Out'), movementType('Internal')]).toEqual([
      'Receipt',
      'Issue',
      'Transfer',
    ]);
  });

  it('work order groups follow the work order KPIs', () => {
    expect(workOrderGroups('In Progress', '2026-01-01', '2026-02-01')).toEqual([
      'In Progress',
      'Active',
      'Delayed',
    ]);
    expect(workOrderGroups('Released', '2026-03-01', '2026-02-01')).toEqual(['Released', 'Active']);
    expect(workOrderGroups('Closed', '2026-01-01', '2026-02-01')).toEqual(['Closed', 'Completed']);
    expect(workOrderGroups('Draft', '2026-01-01', '2026-02-01')).toEqual(['Draft']);
  });

  it('purchase order groups follow the PO KPIs', () => {
    expect(purchaseOrderGroups('Approved', '2026-01-01', '2026-02-01')).toEqual([
      'Approved',
      'Total',
      'Issued',
      'Overdue',
    ]);
    expect(purchaseOrderGroups('Fully Received', '2026-01-01', '2026-02-01')).toEqual([
      'Fully Received',
      'Total',
      'Received',
    ]);
    expect(purchaseOrderGroups('Cancelled', '2026-01-01', '2026-02-01')).toEqual(['Cancelled']);
  });

  it('OEE factors from time and counts', () => {
    const f = oeeFactors({
      planned: 100,
      operating: 80,
      net: 60,
      productive: 50,
      total: 10,
      good: 9,
    });
    expect(f.availability).toBeCloseTo(0.8);
    expect(f.performance).toBeCloseTo(0.75);
    expect(f.quality).toBeCloseTo(0.9);
    expect(
      oeeFactors({ planned: 0, operating: 0, net: 0, productive: 0, total: 0, good: 0 })
        .availability,
    ).toBe(0);
  });

  it('passes the company query to every builder', async () => {
    for (const [key, def] of Object.entries(DETAIL_ROW_REPORTS)) {
      const seen: string[] = [];
      const out = await def.build(async (sql) => {
        seen.push(sql);
        return [];
      });
      expect(Array.isArray(out.rows ?? out.accounts)).toBe(true);
      for (const sql of seen) expect(sql).toContain('$1');
      expect(seen.length).toBeGreaterThan(0);
      expect(key).toMatch(/^[a-z-]+(\.[a-z-]+){1,2}$/);
    }
  });

  it('attendance, review and project groups follow their KPIs', () => {
    expect(attendanceGroups('Late', 15, 0)).toEqual(['Late', 'Present']);
    expect(attendanceGroups('Present', 0, 2)).toEqual(['Present', 'Overtime']);
    expect(attendanceGroups('Absent', 0, 0)).toEqual(['Absent']);
    expect(reviewGroups(4.2, 'Completed', '2026-01-01', '2026-02-01')).toEqual(['High']);
    expect(reviewGroups(2, 'Draft', '2026-01-15', '2026-02-01')).toEqual(['Low', 'Due']);
    expect(reviewGroups(null, 'Draft', '2026-03-15', '2026-02-01')).toEqual([]);
    expect(
      projectGroups({
        status: 'in_progress',
        budget: 100,
        actual: 120,
        progress: 50,
        schedule: 40,
      }),
    ).toEqual(['in_progress', 'Active', 'Over Budget', 'On Schedule']);
    expect(
      projectGroups({ status: 'completed', budget: 0, actual: 0, progress: 100, schedule: 100 }),
    ).toEqual(['completed']);
  });

  it('NPS groups', () => {
    expect([10, 9, 8, 7, 6, 0].map(npsCategory)).toEqual([
      'Promoter',
      'Promoter',
      'Passive',
      'Passive',
      'Detractor',
      'Detractor',
    ]);
    expect(npsCategory(null)).toBeNull();
  });

  it('bank reconciliation proof balances when everything open is explained', () => {
    // Books: +1000 receipt reconciled, +500 deposit not on statement, -200 cheque not cleared.
    // Bank: +1000 matched, -25 charges not in books. Book 1300; bank 975.
    const p = reconciliationProof(
      1300,
      975,
      [
        { amount: 1000, reconciled: true },
        { amount: 500, reconciled: false },
        { amount: -200, reconciled: false },
      ],
      [
        { amount: 1000, matched: true },
        { amount: -25, matched: false },
      ],
    );
    expect(p).toMatchObject({
      depositsInTransit: 500,
      outstandingPayments: 200,
      unrecordedDebits: 25,
      adjustedBankBalance: 1275,
      adjustedBookBalance: 1275,
      difference: 0,
      reconciledCount: 2,
      unmatchedCount: 3,
    });
    expect(reconciliationProof(100, null, [], []).difference).toBeNull();
  });
});
