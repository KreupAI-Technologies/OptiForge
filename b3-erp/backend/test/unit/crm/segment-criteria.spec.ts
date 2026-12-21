import {
  evaluateSegment,
  orderTotals,
  readRules,
  ruleMatches,
  customerProfile,
} from '../../../src/modules/crm/engines/segment-criteria';

const now = new Date('2026-12-19T00:00:00Z');
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);

const customers = [
  {
    id: 'a',
    customerName: 'Taj',
    industry: 'Hospitality',
    location: 'Mumbai',
    accountStatus: 'Active',
    createdAt: daysAgo(400),
  },
  {
    id: 'b',
    customerName: 'Apollo',
    industry: 'Healthcare',
    location: 'Pune',
    accountStatus: 'Active',
    createdAt: daysAgo(200),
  },
  {
    id: 'c',
    customerName: 'Oberoi',
    industry: 'Hospitality',
    location: 'Delhi',
    accountStatus: 'Inactive',
    createdAt: daysAgo(10),
  },
  {
    id: 'd',
    customerName: 'Lemon Tree',
    industry: 'Hospitality',
    location: 'Goa',
    accountStatus: 'Active',
    createdAt: daysAgo(5),
  },
];
const orders = orderTotals(
  [
    { customerId: 'a', totalAmount: 400000, orderDate: daysAgo(30), status: 'confirmed' },
    { customerId: 'a', totalAmount: 100000, orderDate: daysAgo(500), status: 'delivered' },
    { customerId: 'a', totalAmount: 999999, orderDate: daysAgo(3), status: 'Cancelled' },
    { customerId: 'b', totalAmount: '50000', orderDate: daysAgo(60), status: 'draft' },
    { customerId: null, totalAmount: 1, orderDate: daysAgo(1), status: 'draft' },
  ],
  now,
);

describe('segment order totals', () => {
  it('sums live orders and counts the last 12 months', () => {
    expect(orders.get('a')).toEqual({
      totalSpent: 500000,
      ordersLast12Months: 1,
      lastOrderDate: daysAgo(30).toISOString(),
    });
    expect(orders.get('b')?.totalSpent).toBe(50000);
    expect(orders.has('c')).toBe(false);
  });
});

describe('segment rules', () => {
  it('reads rule objects and keeps legacy strings apart', () => {
    expect(
      readRules([{ field: 'industry', operator: 'equals', value: 'x' }, 'High value', 7]),
    ).toEqual({
      rules: [{ field: 'industry', operator: 'equals', value: 'x' }],
      unreadable: ['High value'],
    });
  });

  it('matches by operator', () => {
    const p = customerProfile(customers[0], orders.get('a'), now);
    expect(
      ruleMatches({ field: 'total_spent', operator: 'greater_than', value: '100000' }, p),
    ).toBe(true);
    expect(ruleMatches({ field: 'total_spent', operator: 'equals', value: '500000' }, p)).toBe(
      true,
    );
    expect(ruleMatches({ field: 'location', operator: 'in_list', value: 'Pune, mumbai' }, p)).toBe(
      true,
    );
    expect(ruleMatches({ field: 'location', operator: 'starts_with', value: 'Mum' }, p)).toBe(true);
    expect(ruleMatches({ field: 'active_duration', operator: 'less_than', value: '365' }, p)).toBe(
      false,
    );
  });

  it('counts members, revenue and 90-day growth', () => {
    const s = evaluateSegment(
      [
        { field: 'industry', operator: 'equals', value: 'hospitality' },
        { field: 'customer_status', operator: 'equals', value: 'active' },
        { field: 'region', operator: 'equals', value: '' },
      ],
      customers,
      orders,
      now,
    );
    expect(s).toEqual({
      customerCount: 2,
      totalRevenue: 500000,
      avgLifetimeValue: 250000,
      growthRate: 100,
      unmeasurable: [],
      memberIds: ['a', 'd'],
    });
  });

  it('gives no figures when criteria cannot be evaluated', () => {
    const s = evaluateSegment(
      ['Annual revenue > 1M', { field: 'company_size', operator: 'greater_than', value: '50' }],
      customers,
      orders,
      now,
    );
    expect(s.customerCount).toBeNull();
    expect(s.unmeasurable).toEqual(['company_size', 'Annual revenue > 1M']);
  });

  it('has no growth rate without members older than 90 days', () => {
    expect(
      evaluateSegment(
        [{ field: 'location', operator: 'equals', value: 'Goa' }],
        customers,
        orders,
        now,
      ).growthRate,
    ).toBeNull();
  });
});
