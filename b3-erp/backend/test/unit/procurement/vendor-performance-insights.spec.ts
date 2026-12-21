import {
  periodRange,
  vendorPerformance,
} from '../../../src/modules/procurement/services/vendor-performance-insights';

const LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const today = new Date(2026, 11, 19);

const vendors = [
  { id: 'v1', name: 'Steel Co', code: 'V1', category: 'Raw' },
  { id: 'v2', name: 'Bolt Co', code: 'V2', category: 'Parts' },
];
const evaluations = [
  {
    vendorId: 'v1',
    status: 'Approved',
    evaluationDate: '2026-11-15',
    overallScore: 90,
    qualityScore: 92,
    deliveryScore: 88,
    priceScore: 85,
    responsivenessScore: 95,
    complianceScore: 90,
  },
  { vendorId: 'v1', status: 'Approved', evaluationDate: '2026-08-01', overallScore: 80 },
  {
    vendorId: 'v2',
    status: 'Approved',
    evaluationDate: '2026-12-01',
    overallScore: 60,
    qualityScore: 55,
  },
  { vendorId: 'v2', status: 'Rejected', evaluationDate: '2026-12-10', overallScore: 99 },
];
const orders = [
  {
    id: 'p1',
    vendorId: 'v1',
    status: 'Approved',
    poDate: '2026-10-01',
    deliveryDate: '2026-10-11',
    totalAmount: 1000,
  },
  {
    id: 'p2',
    vendorId: 'v1',
    status: 'Closed',
    poDate: '2026-11-01',
    deliveryDate: '2026-11-10',
    totalAmount: 500,
  },
  {
    id: 'p3',
    vendorId: 'v2',
    status: 'Draft',
    poDate: '2026-11-01',
    deliveryDate: '2026-11-05',
    totalAmount: 900,
  },
  {
    id: 'p4',
    vendorId: 'v2',
    status: 'Approved',
    poDate: '2026-07-01',
    deliveryDate: '2026-07-10',
    totalAmount: 400,
  },
];
const receipts = [
  {
    purchaseOrderId: 'p1',
    vendorId: 'v1',
    status: 'Accepted',
    grnDate: '2026-10-11',
    totalAcceptedAmount: 950,
    totalRejectedAmount: 50,
  },
  {
    purchaseOrderId: 'p2',
    vendorId: 'v1',
    status: 'Posted',
    grnDate: '2026-11-15',
    totalAcceptedAmount: 500,
    totalRejectedAmount: 0,
  },
  {
    purchaseOrderId: 'p4',
    vendorId: 'v2',
    status: 'Accepted',
    grnDate: '2026-07-08',
    totalAcceptedAmount: 400,
    totalRejectedAmount: 0,
  },
  { purchaseOrderId: 'p3', vendorId: 'v2', status: 'Draft', grnDate: '2026-11-02' },
];
const inspections = [
  {
    supplierId: 'v1',
    result: 'pass',
    quantity: 100,
    defectsFound: 2,
    updatedAt: new Date(2026, 9, 12),
  },
  {
    supplierId: 'v1',
    result: 'fail',
    quantity: 100,
    defectsFound: 8,
    updatedAt: new Date(2026, 10, 16),
  },
  { supplierId: 'v2', result: 'pending', updatedAt: new Date(2026, 10, 1) },
];

describe('vendor performance insights', () => {
  it('period ranges', () => {
    const q = periodRange('quarter', today);
    expect([q.from.getMonth(), q.to.getMonth(), q.prevFrom.getMonth()]).toEqual([9, 0, 6]);
    expect(periodRange('month', today).from.getDate()).toBe(1);
  });

  it('builds the quarter from evaluations, POs, receipts and inspections', () => {
    const r = vendorPerformance({
      vendors,
      evaluations,
      orders,
      receipts,
      inspections,
      period: 'quarter',
      today,
      monthLabels: LABELS,
    });
    const v1 = r.vendors.find((v) => v.vendorId === 'v1')!;
    expect(v1).toMatchObject({
      overallScore: 90,
      trend: 'improving',
      riskLevel: 'low',
      orderVolume: 2,
      totalSpend: 1500,
      receipts: 2,
      onTimeDeliveryRate: 50,
      averageLeadTime: 12,
      acceptanceRate: 96.7,
      inspections: 2,
      defectRate: 5,
    });
    const v2 = r.vendors.find((v) => v.vendorId === 'v2')!;
    expect(v2).toMatchObject({
      overallScore: 60,
      trend: null,
      riskLevel: 'high',
      orderVolume: 0,
      receipts: 0,
      onTimeDeliveryRate: null,
    });
    expect(r.stats).toMatchObject({
      avgScore: 75,
      totalSpend: 1500,
      previousSpend: 400,
      onTimeRate: 50,
      onTimeChange: -50,
      acceptanceRate: 96.7,
      acceptanceChange: -3.3,
      highRiskVendors: 1,
      improvingVendors: 1,
    });
    // previous quarter end: only v1's August evaluation (80) existed
    expect(r.stats.avgScoreChange).toBe(-5);
    expect(r.deliveryDistribution.map((d) => d.value)).toEqual([0, 1, 0, 1]);
    expect(r.inspectionResults).toEqual([
      { supplier: 'Steel Co', passed: 1, failed: 1, defectRate: 5 },
    ]);
    expect(r.categoryPerformance).toEqual([
      { category: 'Raw', score: 90, vendors: 1 },
      { category: 'Parts', score: 60, vendors: 1 },
    ]);
    expect(r.trend.find((m) => m.month === 'Nov')).toMatchObject({
      evaluations: 1,
      quality: 92,
      service: 95,
    });
  });

  it('filters by vendor category', () => {
    const r = vendorPerformance({
      vendors,
      evaluations,
      orders,
      receipts,
      inspections,
      period: 'year',
      category: 'Parts',
      today,
      monthLabels: LABELS,
    });
    expect(r.vendors.map((v) => v.vendorId)).toEqual(['v2']);
    expect(r.stats).toMatchObject({ totalSpend: 400, onTimeRate: 100 });
    expect(r.categories).toEqual(['Parts', 'Raw']);
  });
});
