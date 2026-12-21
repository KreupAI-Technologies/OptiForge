import { categoryOverview } from '../../../src/modules/procurement/services/category-insights';

const LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

describe('category overview', () => {
  const now = new Date('2026-12-19T00:00:00Z');
  const cats = [
    { id: 'c1', name: 'Steel', budget: 1000, supplierAssignments: [{ vendorId: 'v1' }] },
    { id: 'c2', name: 'Paint', budget: 0, supplierAssignments: [] },
  ];
  const orders = [
    { vendorId: 'v1', totalAmount: 100, exchangeRate: 2, status: 'Approved', poDate: '2026-12-01' },
    { vendorId: 'v1', totalAmount: 300, status: 'Closed', poDate: '2026-02-10' },
    { vendorId: 'v1', totalAmount: 999, status: 'Draft', poDate: '2026-12-01' },
    { vendorId: 'v1', totalAmount: 999, status: 'Approved', poDate: '2025-12-01' },
    { vendorId: 'v2', totalAmount: 999, status: 'Approved', poDate: '2026-12-01' },
  ];
  const initiatives = [
    { category: 'steel', status: 'active', actualSavings: 30 },
    { category: 'Steel', status: 'cancelled', actualSavings: 99 },
  ];

  it('measures spend with assigned suppliers this year, in base currency', () => {
    const o = categoryOverview(cats, orders, initiatives, now, LABELS);
    expect(o.categories[0]).toMatchObject({
      id: 'c1',
      spentYtd: 500,
      orders: 2,
      utilization: 50,
      actualSavings: 30,
      initiatives: 1,
      activeInitiatives: 1,
    });
    expect(o.categories[0].quarters).toEqual([300, 0, 0, 200]);
    expect(o.categories[0].monthly.at(-1)).toEqual({ month: 'Dec', spend: 200 });
    expect(o.categories[1]).toMatchObject({ spentYtd: 0, utilization: null, actualSavings: 0 });
    expect(o.quarterly[0]).toEqual({ quarter: 'Q1 2026', budget: 250, spent: 300 });
  });
});
