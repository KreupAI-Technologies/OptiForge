import {
  monthsBetween,
  spendDashboard,
} from '../../../src/modules/procurement/services/spend-dashboard';

const rec = (o: Partial<Parameters<typeof spendDashboard>[0][number]>) => ({
  transactionDate: '2026-11-03',
  poNumber: 'PO-1',
  vendorId: 'v1',
  vendorName: 'Acme',
  categoryName: 'Steel',
  department: 'Production',
  amount: 100,
  isContractCompliant: true,
  paymentTerms: 'Net 30',
  ...o,
});

const range = {
  start: '2026-10-01',
  end: '2026-12-19',
  previousStart: '2026-07-13',
  previousEnd: '2026-09-30',
};

describe('spend dashboard', () => {
  const current = [
    rec({}),
    rec({ poNumber: 'PO-1', amount: 300 }),
    rec({
      poNumber: 'PO-2',
      vendorId: 'v2',
      vendorName: 'Bolt',
      categoryName: 'Logistics',
      department: '',
      amount: 600,
      isContractCompliant: false,
      paymentTerms: '',
      transactionDate: '2026-12-15',
    }),
  ];
  const previous = [rec({ amount: 500, transactionDate: '2026-08-01' })];
  const budgets = [
    {
      name: 'Production',
      budgetType: 'department',
      fiscalYear: '2026-27',
      budget: 10000,
      spent: 2000,
      committed: 500,
    },
    { name: 'steel', budgetType: 'category', fiscalYear: '2026', budget: 800 },
    { name: 'Old', budgetType: 'department', fiscalYear: '2019', budget: 99999 },
  ];
  const d = spendDashboard(current, previous, budgets, range);

  it('totals the window and compares with the window before', () => {
    expect(d.totals).toEqual({
      spend: 1000,
      previousSpend: 500,
      change: 100,
      purchaseOrders: 2,
      lines: 3,
      avgOrderValue: 500,
      suppliers: 2,
      previousSuppliers: 1,
      nonContractSpend: 600,
      nonContractShare: 60,
    });
    expect(d.budget).toEqual({ budget: 10000, consumed: 2500, remaining: 7500, used: 25 });
  });

  it('breaks spend down by category with prior spend and category budgets', () => {
    expect(d.categories).toEqual([
      {
        category: 'Logistics',
        current: 600,
        previous: 0,
        change: null,
        share: 60,
        budget: null,
        suppliers: 1,
        transactions: 1,
      },
      {
        category: 'Steel',
        current: 400,
        previous: 500,
        change: -20,
        share: 40,
        budget: 800,
        suppliers: 1,
        transactions: 2,
      },
    ]);
  });

  it('fills every month of the window and the last 8 weeks', () => {
    expect(d.monthly.map((m) => [m.month, m.spend, m.orders])).toEqual([
      ['2026-10', 0, 0],
      ['2026-11', 400, 1],
      ['2026-12', 600, 1],
    ]);
    expect(d.monthly[1].byCategory).toEqual({ Logistics: 0, Steel: 400 });
    expect(d.weekly).toHaveLength(8);
    expect(d.weekly[7]).toEqual({ weekStart: '2026-12-13', spend: 600, orders: 1 });
  });

  it('ranks suppliers and reports concentration, terms, departments and the cube', () => {
    expect(d.suppliers[0]).toEqual({
      vendorId: 'v2',
      supplier: 'Bolt',
      category: 'Logistics',
      spend: 600,
      share: 60,
      orders: 1,
      change: null,
    });
    expect(d.suppliers[1].change).toBe(-20);
    expect(d.concentration[0]).toEqual({ top: 5, share: 100, suppliers: 2 });
    expect(d.paymentTerms).toEqual([
      { terms: 'Not set', spend: 600, share: 60, suppliers: 1 },
      { terms: 'Net 30', spend: 400, share: 40, suppliers: 1 },
    ]);
    expect(d.departments.map((x) => x.department)).toEqual(['Not set', 'Production']);
    expect(d.cube[0]).toEqual({
      category: 'Logistics',
      supplier: 'Bolt',
      department: 'Not set',
      spend: 600,
      share: 60,
    });
  });

  it('lists months across a year end', () => {
    expect(monthsBetween('2025-11-20', '2026-02-01')).toEqual([
      '2025-11',
      '2025-12',
      '2026-01',
      '2026-02',
    ]);
  });
});
