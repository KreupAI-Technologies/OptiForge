import {
  CloseFacts,
  closeEvidence,
} from '../../../src/modules/finance/services/period-close-evidence';

const facts = (o: Partial<CloseFacts> = {}): CloseFacts => ({
  period: { start: '2026-11-01', end: '2026-11-30', isCurrent: true },
  stock: { value: 1000, items: 4 },
  ledgerInventory: 1000,
  accruals: { posted: 1, postedAmount: 500, open: [] },
  openJournals: [],
  banks: [{ name: 'HDFC Current', reconciledThrough: '2026-11-30' }],
  depreciation: { active: 2, missing: [] },
  pnl: { revenue: 10000, cogs: 6000, grossProfit: 4000, expenses: 1500, net: 2500 },
  otherStepsOpen: [],
  ...o,
});

describe('period close evidence', () => {
  it('has nothing blocking when the books are in order', () => {
    const e = closeEvidence(facts());
    for (const step of Object.values(e)) expect(step.blocking).toEqual([]);
    expect(e.inventory_valuation.warnings).toEqual([]);
    expect(e.management_review.figures.find((x) => x.label === 'Net margin %')?.value).toBe(25);
  });

  it('blocks on open accruals, unreconciled banks, missing depreciation and open steps', () => {
    const e = closeEvidence(
      facts({
        ledgerInventory: 800,
        accruals: {
          posted: 0,
          postedAmount: 0,
          open: [{ journalNumber: 'JE-9', status: 'Draft' }],
        },
        openJournals: [{ journalNumber: 'JE-9', status: 'Draft' }],
        banks: [
          { name: 'HDFC', reconciledThrough: '2026-10-31' },
          { name: 'SBI', reconciledThrough: null },
        ],
        depreciation: { active: 2, missing: [{ assetCode: 'FA-1', assetName: 'Lathe' }] },
        otherStepsOpen: ['Bank Reconciliation'],
      }),
    );
    expect(e.inventory_valuation.warnings[0]).toMatch(/differ by 200/);
    expect(e.accruals_provisions.blocking[0]).toMatch(/JE-9 \(Draft\)/);
    expect(e.accruals_provisions.warnings[0]).toMatch(/No accrual journal/);
    expect(e.bank_reconciliation.blocking[0]).toBe(
      'Reconcile HDFC (last to 2026-10-31), SBI (never) through 2026-11-30',
    );
    expect(e.depreciation.blocking[0]).toMatch(/FA-1 Lathe/);
    expect(e.management_review.blocking).toHaveLength(2);
  });

  it('only warns about stock vs ledger timing for a past period', () => {
    const e = closeEvidence(
      facts({
        period: { start: '2026-01-01', end: '2026-01-31', isCurrent: false },
        ledgerInventory: 1,
      }),
    );
    expect(e.inventory_valuation.warnings[0]).toMatch(/today's/);
  });
});
