import { estimateSegment, ruleMatches } from './segment-criteria';

const now = new Date('2026-12-19T00:00:00Z');
const customers = [
  { industry: 'Hospitality', location: 'Mumbai', accountStatus: 'Active', lifetimeValue: 500000, totalOrders: 12, createdAt: '2025-12-19T00:00:00Z' },
  { industry: 'Healthcare', location: 'Pune', accountStatus: 'Inactive', lifetimeValue: '90000', totalOrders: 2, createdAt: '2026-12-01T00:00:00Z' },
  { industry: 'Hospitality', location: 'Delhi', accountStatus: 'Active', lifetimeValue: null, totalOrders: 0 },
];

describe('segment criteria', () => {
  it('compares numbers and text per operator', () => {
    expect(ruleMatches({ field: 'total_spent', operator: 'greater_than', value: '100000' }, customers[0], now)).toBe(true);
    expect(ruleMatches({ field: 'total_spent', operator: 'greater_than', value: '100000' }, customers[1], now)).toBe(false);
    expect(ruleMatches({ field: 'industry', operator: 'equals', value: 'hospitality' }, customers[0], now)).toBe(true);
    expect(ruleMatches({ field: 'location', operator: 'in_list', value: 'Pune, Delhi' }, customers[1], now)).toBe(true);
    expect(ruleMatches({ field: 'active_duration', operator: 'greater_than', value: '300' }, customers[0], now)).toBe(true);
    expect(ruleMatches({ field: 'total_spent', operator: 'less_than', value: '1' }, customers[2], now)).toBe(false);
  });

  it('ANDs rules and ignores blank values', () => {
    const est = estimateSegment([
      { field: 'industry', operator: 'equals', value: 'Hospitality' },
      { field: 'customer_status', operator: 'equals', value: 'active' },
      { field: 'purchase_frequency', operator: 'greater_than', value: '' },
    ], customers, now);
    expect(est).toEqual({ count: 2, unmeasurable: [] });
  });

  it('refuses to estimate fields the CRM does not record', () => {
    expect(estimateSegment([{ field: 'annual_revenue', operator: 'greater_than', value: '1' }], customers, now))
      .toEqual({ count: null, unmeasurable: ['annual_revenue'] });
  });
});
