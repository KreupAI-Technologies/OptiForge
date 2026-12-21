import {
  classifyVendors,
  committedSpend,
  monthlySpend,
  overallGoal,
} from '../../../src/modules/procurement/services/diversity-insights';

const vendors = [
  { id: 'v1', name: 'Asha Steels', msmeRegistration: 'UDYAM-KL-01-0000001' },
  { id: 'v2', name: 'Big Corp' },
  { id: 'v3', name: 'Women Co' },
  { id: 'v4', name: 'Lapsed', msmeRegistration: '' },
];
const programs = [
  {
    supplierId: 'v3',
    category: 'Women-owned',
    certificationType: 'WEConnect',
    status: 'prospect',
    updatedAt: '2026-01-01',
  },
  {
    supplierId: 'v3',
    category: 'Women-owned',
    certificationType: 'WEConnect',
    status: 'certified',
    updatedAt: '2026-06-01',
  },
  { supplierId: 'v4', category: 'SC/ST-owned', status: 'inactive', updatedAt: '2026-06-01' },
  { supplierId: null, category: 'Women-owned', goalPercent: 10 },
  { supplierId: null, category: 'All', goalPercent: '25' },
];
const orders = [
  { vendorId: 'v1', poDate: '2026-12-02', totalAmount: 100, status: 'Approved' },
  { vendorId: 'v2', poDate: '2026-12-03', totalAmount: 300, status: 'Submitted' },
  { vendorId: 'v3', poDate: '2026-11-10', totalAmount: '200', status: 'Fully Received' },
  { vendorId: 'v3', poDate: '2026-12-10', totalAmount: 999, status: 'Draft' },
  { vendorId: 'v2', poDate: '2026-12-11', totalAmount: 999, status: 'Cancelled' },
];

describe('diversity insights', () => {
  const c = classifyVendors(vendors, programs, orders);

  it('uses the latest active program, else MSME registration, else Standard', () => {
    expect(c.map((x) => [x.vendorId, x.classification, x.certified, x.source])).toEqual([
      ['v1', 'MSME', true, 'msme'],
      ['v2', 'Standard', false, 'none'],
      ['v3', 'Women-owned', true, 'program'],
      ['v4', 'Standard', false, 'none'],
    ]);
  });

  it('counts only committed order spend', () => {
    expect(c.find((x) => x.vendorId === 'v3')!.spend).toBe(200);
    expect(c.find((x) => x.vendorId === 'v2')!.spend).toBe(300);
  });

  it('total committed spend includes orders of unknown vendors', () => {
    expect(
      committedSpend([...orders, { vendorId: 'VND-X', totalAmount: 50, status: 'Approved' }]),
    ).toBe(650);
  });

  it('prefers an overall goal row', () => {
    expect(overallGoal(programs)).toBe(25);
    expect(overallGoal(programs.slice(0, 4))).toBe(10);
    expect(overallGoal([])).toBeNull();
  });

  it('splits monthly spend into diverse and total with the goal as target', () => {
    const labels = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];
    const m = monthlySpend(c, orders, 25, new Date('2026-12-19T00:00:00Z'), labels, 2);
    expect(m).toEqual([
      { month: 'Nov', diverseSpend: 200, totalSpend: 200, target: 50 },
      { month: 'Dec', diverseSpend: 100, totalSpend: 400, target: 100 },
    ]);
  });
});
