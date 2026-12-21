import {
  costCenterRows,
  monthKeys,
  monthlyMatrix,
  prorate,
  revenueByParty,
} from '../../../src/modules/finance/services/financial-analysis';

describe('prorate', () => {
  it('takes the share of days that overlap', () => {
    expect(prorate(3650, '2026-04-01', '2027-03-31', '2026-04-01', '2026-04-10')).toBe(100);
    expect(prorate(1000, '2026-04-01', '2027-03-31', '2025-01-01', '2028-01-01')).toBe(1000);
    expect(prorate(1000, '2026-04-01', '2027-03-31', '2027-04-01', '2027-05-01')).toBe(0);
  });
});

describe('revenueByParty', () => {
  const docs = [
    {
      partyId: 'a',
      partyName: 'Alpha',
      isCreditNote: false,
      date: '2026-05-10',
      subtotal: 1000,
      tax: 180,
    },
    {
      partyId: 'a',
      partyName: 'Alpha',
      isCreditNote: true,
      date: '2026-05-20',
      subtotal: 200,
      tax: 36,
    },
    {
      partyId: 'a',
      partyName: 'Alpha',
      isCreditNote: false,
      date: '2026-04-15',
      subtotal: 400,
      tax: 72,
    },
    {
      partyId: 'b',
      partyName: 'Beta',
      isCreditNote: false,
      date: '2026-05-01',
      subtotal: 200,
      tax: 36,
    },
    {
      partyId: 'c',
      partyName: 'Gamma',
      isCreditNote: false,
      date: '2025-01-01',
      subtotal: 999,
      tax: 0,
    },
  ];
  const rows = revenueByParty(docs, '2026-05-01', '2026-05-31', '2026-03-31', '2026-04-30');

  it('nets credit notes and compares with the previous period', () => {
    expect(rows.map((r) => [r.partyName, r.revenue, r.previous, r.growth, r.share])).toEqual([
      ['Alpha', 800, 400, 100, 80],
      ['Beta', 200, 0, null, 20],
    ]);
    expect(rows[0]).toMatchObject({ invoices: 1, creditNotes: 1, tax: 144 });
  });
});

it('lists months ending with the month of the date', () => {
  expect(monthKeys('2026-02-14', 3)).toEqual(['2025-12', '2026-01', '2026-02']);
});

describe('monthlyMatrix', () => {
  it('lays accounts against months and totals both ways', () => {
    const m = monthlyMatrix(
      [
        { month: '2026-01', accountId: 'rent', amount: 100 },
        { month: '2026-02', accountId: 'rent', amount: 100 },
        { month: '2026-02', accountId: 'power', amount: 50 },
        { month: '2025-11', accountId: 'rent', amount: 999 },
      ],
      [
        { id: 'rent', code: '6010', name: 'Rent' },
        { id: 'power', code: '6020', name: 'Power' },
      ],
      ['2026-01', '2026-02'],
    );
    expect(m.lines.map((l) => [l.accountName, l.values, l.total])).toEqual([
      ['Rent', [100, 100], 200],
      ['Power', [0, 50], 50],
    ]);
    expect(m.totals).toEqual([100, 150]);
    expect(m.lastMonthChange).toBe(50);
  });
});

describe('costCenterRows', () => {
  it('joins actuals to masters and budgets, unassigned last', () => {
    const rows = costCenterRows(
      [
        { costCenter: 'PROD', income: 0, expense: 300 },
        { costCenter: 'PROD', income: 1000, expense: 0 },
        { costCenter: null, income: 0, expense: 50 },
      ],
      [
        { code: 'PROD', name: 'Production', manager: 'Asha' },
        { code: 'ADMIN', name: 'Admin', manager: null },
      ],
      new Map([['PROD', 600]]),
      '(none)',
    );
    expect(
      rows.map((r) => [r.code, r.income, r.expense, r.budget, r.variance, r.utilization]),
    ).toEqual([
      ['PROD', 1000, 300, 600, 300, 50],
      ['ADMIN', 0, 0, 0, 0, null],
      ['(none)', 0, 50, 0, -50, null],
    ]);
    expect(rows[2].name).toBe('No cost centre');
  });
});
