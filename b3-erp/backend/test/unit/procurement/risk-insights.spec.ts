import {
  levelOf,
  registerSummary,
  registerTrend,
  vendorSignals,
} from '../../../src/modules/procurement/services/risk-insights';

const today = new Date('2026-12-19T00:00:00Z');
const register = [
  {
    id: 'r1',
    supplierId: 'v1',
    category: 'supply',
    riskLevel: 'high',
    likelihood: 4,
    impact: 4,
    status: 'identified',
    reviewDate: '2026-12-01',
    createdAt: '2026-12-02',
  },
  {
    id: 'r2',
    supplierId: 'v1',
    category: 'supply',
    riskLevel: null,
    likelihood: 5,
    impact: 5,
    status: 'mitigating',
    reviewDate: '2027-01-10',
    createdAt: '2026-11-02',
  },
  {
    id: 'r3',
    supplierId: 'v2',
    category: 'financial',
    riskLevel: 'low',
    likelihood: 1,
    impact: 2,
    status: 'closed',
    createdAt: '2026-12-05',
  },
];

describe('risk insights', () => {
  it('bands likelihood x impact', () => {
    expect([levelOf(5, 4), levelOf(3, 4), levelOf(2, 3), levelOf(1, 5)]).toEqual([
      'critical',
      'high',
      'medium',
      'low',
    ]);
  });

  it('summarises open risks, overdue reviews, heat map and categories', () => {
    const s = registerSummary(register, today);
    expect(s).toMatchObject({
      total: 3,
      open: 2,
      overdueReviews: 1,
      byLevel: { critical: 1, high: 1, medium: 0, low: 0 },
    });
    expect(s.matrix[3][3]).toBe(1);
    expect(s.matrix[4][4]).toBe(1);
    expect(s.byCategory).toEqual([
      { name: 'supply', total: 2, closed: 0, mitigating: 1, completion: 0 },
      { name: 'financial', total: 1, closed: 1, mitigating: 0, completion: 100 },
    ]);
  });

  it('counts risks raised per month', () => {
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
    expect(registerTrend(register, today, labels, 2)).toEqual([
      { month: 'Nov', critical: 1, high: 0, medium: 0, low: 0 },
      { month: 'Dec', critical: 0, high: 1, medium: 0, low: 1 },
    ]);
  });

  it('scores vendors from their latest evaluation and spend share only', () => {
    const v = vendorSignals(
      [
        { id: 'v1', name: 'A' },
        { id: 'v2', name: 'B' },
        { id: 'v3', name: 'C' },
      ],
      [
        { vendorId: 'v1', totalAmount: 300, status: 'Approved' },
        { vendorId: 'v2', totalAmount: 100, status: 'Submitted' },
        { vendorId: 'v2', totalAmount: 900, status: 'Draft' },
      ],
      [
        {
          vendorId: 'v1',
          evaluationDate: '2026-01-01',
          overallScore: 90,
          qualityScore: 90,
          deliveryScore: 90,
          priceScore: 90,
          complianceScore: 90,
        },
        {
          vendorId: 'v1',
          evaluationDate: '2026-10-01',
          overallScore: 60,
          qualityScore: 40,
          deliveryScore: 70,
          priceScore: 80,
          complianceScore: 50,
        },
      ],
      register,
    );
    expect(v[0]).toMatchObject({
      vendorId: 'v1',
      spend: 300,
      spendShare: 75,
      evaluationScore: 60,
      level: 'high',
      openRisks: 2,
      factors: { quality: 60, delivery: 30, price: 20, compliance: 50 },
    });
    expect(v[1]).toMatchObject({
      vendorId: 'v2',
      spendShare: 25,
      level: 'unassessed',
      factors: null,
      openRisks: 0,
    });
  });
});
