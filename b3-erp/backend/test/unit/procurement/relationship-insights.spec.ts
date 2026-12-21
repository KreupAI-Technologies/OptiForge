import {
  collaborationSummary,
  healthOf,
  relationshipInsights,
  tierOf,
} from '../../../src/modules/procurement/services/relationship-insights';

const today = new Date(2026, 11, 19);

const vendors = [
  {
    id: 'v1',
    name: 'Steel Co',
    category: 'Raw Materials',
    status: 'active',
    isApproved: true,
    city: 'Pune',
    country: 'India',
    certifications: ['ISO 9001', { name: 'ISO 14001' }],
    createdAt: new Date(2026, 10, 1),
  },
  {
    id: 'v2',
    name: 'Bolt Co',
    category: 'Components',
    status: 'active',
    isApproved: true,
    createdAt: new Date(2025, 0, 1),
  },
  { id: 'v3', name: 'New Co', category: null, status: 'active', isApproved: false },
];
const orders = [
  { vendorId: 'v1', totalAmount: 900, status: 'Approved' },
  { vendorId: 'v2', totalAmount: 100, status: 'Closed' },
];
const contracts = [
  { vendorId: 'v1', status: 'active', startDate: '2026-01-01', endDate: '2027-01-01' },
  { vendorId: 'v2', status: 'active', startDate: '2025-01-01', endDate: '2025-12-31' },
];
const evaluations = [
  {
    vendorId: 'v1',
    status: 'Approved',
    evaluationDate: new Date(2026, 11, 1),
    overallScore: 92,
    qualityScore: 90,
    deliveryScore: 94,
    priceScore: 88,
    responsivenessScore: 96,
    complianceScore: 100,
  },
  { vendorId: 'v1', status: 'Approved', evaluationDate: '2026-09-01', overallScore: 70 },
  {
    vendorId: 'v2',
    status: 'Approved',
    evaluationDate: new Date(2026, 11, 5),
    overallScore: 55,
    qualityScore: 50,
    deliveryScore: 60,
    priceScore: 55,
    responsivenessScore: 50,
    complianceScore: 60,
  },
  { vendorId: 'v2', status: 'Rejected', evaluationDate: new Date(2026, 11, 10), overallScore: 99 },
];
const engagements = [
  {
    id: 'e1',
    type: 'qbr',
    supplierId: 'v1',
    subject: 'Q4 QBR',
    scheduledDate: '2026-12-01',
    status: 'completed',
    score: 80,
    actionItems: [
      { id: 'a1', text: 'Send forecast', dueDate: '2026-12-10', done: false },
      { id: 'a2', text: 'Share drawings', done: true },
    ],
  },
  {
    id: 'e2',
    type: 'meeting',
    supplierId: 'v1',
    subject: 'Next',
    scheduledDate: '2027-01-05',
    status: 'scheduled',
  },
  {
    id: 'e3',
    type: 'survey',
    supplierId: 'v2',
    subject: 'Survey',
    scheduledDate: '2026-11-01',
    status: 'cancelled',
    actionItems: [{ id: 'a3', text: 'x', done: false }],
  },
];

describe('relationship insights', () => {
  const r = relationshipInsights({
    vendors,
    orders,
    contracts,
    evaluations,
    register: [],
    engagements,
    today,
  });
  const byId = (id: string) => r.suppliers.find((s) => s.id === id)!;

  it('derives tier, health and engagement per supplier from the records', () => {
    const v1 = byId('v1');
    expect(v1).toMatchObject({
      tier: 'strategic',
      spend: 900,
      spendShare: 90,
      activeContracts: 1,
      performanceScore: 92,
      health: 'excellent',
      lastReview: '2026-12-01',
      lastEngagement: '2026-12-01',
      nextEngagement: '2027-01-05',
      engagementScore: 80,
      openActionItems: 1,
      overdueActionItems: 1,
      location: 'Pune, India',
      certifications: ['ISO 9001', 'ISO 14001'],
    });
    // rejected evaluation ignored; expired contract ignored; score < 60 => probation
    expect(byId('v2')).toMatchObject({
      performanceScore: 55,
      activeContracts: 0,
      tier: 'probation',
      health: 'critical',
      openActionItems: 0,
    });
    expect(byId('v3')).toMatchObject({
      tier: 'probation',
      health: 'unassessed',
      category: 'Uncategorised',
      spend: 0,
    });
  });

  it('summarises health, risk, trend and alerts', () => {
    expect(r.summary).toMatchObject({
      totalSuppliers: 3,
      strategic: 1,
      evaluated: 2,
      avgPerformance: 73.5,
      newThisQuarter: 1,
      vendorsAtRisk: 1,
      spendAtRiskShare: 10,
      engagementScore: 80,
      upcomingEngagements: 1,
    });
    expect(r.health).toMatchObject({ excellent: 1, critical: 1, unassessed: 1 });
    const dec = r.performanceTrend[r.performanceTrend.length - 1];
    expect(dec).toMatchObject({ month: 'Dec', strategic: 92, probation: 55, preferred: null });
    expect(r.performanceTrend.find((m) => m.month === 'Sep')).toMatchObject({ strategic: 70 });
    expect(r.alerts.map((a) => a.kind)).toEqual(['risk', 'action', 'excellence']);
    expect(r.riskMatrix).toEqual(
      expect.arrayContaining([{ supplier: 'Bolt Co', impact: 10, probability: 45, spend: 100 }]),
    );
    expect(r.relationshipHealth.find((h) => h.aspect === 'Quality')!.score).toBe(70);
    expect(r.categoryDistribution[0]).toEqual({ name: 'Raw Materials', value: 900, suppliers: 1 });
  });

  it('collaboration counts real engagements, not invented threads', () => {
    const c = collaborationSummary(r, engagements);
    expect(c.summary).toEqual({ activePartners: 1, engagements: 2, openActionItems: 1 });
    expect(c.partners[0]).toMatchObject({ vendorId: 'v1', lastActivity: '2027-01-05' });
  });

  it('tier and health bands', () => {
    expect(
      tierOf({
        approved: true,
        performanceScore: 85,
        riskLevel: 'low',
        spendShare: 2,
        activeContracts: 0,
      }),
    ).toBe('preferred');
    expect(
      tierOf({
        approved: true,
        performanceScore: null,
        riskLevel: 'unassessed',
        spendShare: 0,
        activeContracts: 0,
      }),
    ).toBe('approved');
    expect(healthOf(75)).toBe('good');
    expect(healthOf(60)).toBe('attention');
  });
});
