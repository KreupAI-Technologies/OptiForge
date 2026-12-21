import {
  pendingActions,
  vendorActivities,
  vendorOperations,
  vendorRisks,
  vendorSummary,
} from '../../../src/modules/procurement/services/vendor-management-insights';

const now = new Date(2026, 11, 19);
const d = (y: number, m: number, day: number) => new Date(y, m, day);

const vendors = [
  { id: 'a', name: 'Alpha', status: 'Active', createdAt: d(2025, 1, 1) },
  { id: 'b', name: 'Beta', status: 'Prospective', createdAt: d(2026, 11, 5) },
  { id: 'c', name: 'Gamma', status: 'Blacklisted', createdAt: d(2024, 1, 1) },
];
const orders = [
  {
    id: 'p1',
    poNumber: 'PO-1',
    vendorId: 'a',
    vendorName: 'Alpha',
    status: 'Approved',
    poDate: d(2026, 11, 2),
    totalAmount: 800,
    createdAt: d(2026, 11, 2),
  },
  {
    id: 'p2',
    poNumber: 'PO-2',
    vendorId: 'a',
    vendorName: 'Alpha',
    status: 'Fully Received',
    poDate: d(2026, 5, 1),
    totalAmount: '200',
    createdAt: d(2026, 5, 1),
  },
  {
    id: 'p3',
    poNumber: 'PO-3',
    vendorId: 'c',
    vendorName: 'Gamma',
    status: 'Submitted',
    poDate: d(2026, 11, 10),
    deliveryDate: d(2026, 11, 30),
    totalAmount: 50,
    createdAt: d(2026, 11, 10),
  },
  {
    id: 'p4',
    poNumber: 'PO-4',
    vendorId: 'c',
    vendorName: 'Gamma',
    status: 'Draft',
    poDate: d(2026, 11, 11),
    totalAmount: 999,
    createdAt: d(2026, 11, 11),
  },
];
const evaluations = [
  {
    id: 'e1',
    vendorId: 'a',
    vendorName: 'Alpha',
    evaluationDate: d(2025, 0, 1),
    overallScore: 90,
    rejectionRate: 1,
    qualityScore: 90,
    deliveryScore: 90,
  },
  {
    id: 'e2',
    vendorId: 'a',
    vendorName: 'Alpha',
    evaluationDate: d(2025, 6, 1),
    overallScore: 55,
    rejectionRate: 8,
    qualityScore: 50,
    deliveryScore: 70,
    averageDeliveryDelay: 4,
  },
];
const receipts = [
  {
    id: 'g1',
    grnNumber: 'GRN-1',
    vendorId: 'a',
    vendorName: 'Alpha',
    grnDate: d(2026, 5, 11),
    status: 'Accepted',
    purchaseOrderId: 'p2',
  },
];
const contracts = [
  {
    id: 'k1',
    contractNumber: 'VC-1',
    vendorId: 'a',
    vendorName: 'Alpha',
    status: 'Active',
    endDate: d(2027, 0, 10),
  },
];

describe('vendor management insights', () => {
  it('summarises the vendor base from records', () => {
    expect(vendorSummary(vendors, orders, evaluations, now)).toEqual({
      totalVendors: 3,
      activeVendors: 1,
      newThisMonth: 1,
      inOnboarding: 1,
      blocked: 1,
      evaluatedVendors: 1,
      averageScore: 55,
      spendYtd: 1000,
      posThisMonth: 1,
    });
  });

  it('per-vendor open POs, lead time and latest rejection rate', () => {
    const ops = vendorOperations(orders, receipts, evaluations, now);
    expect(ops.get('a')).toEqual({
      openPOs: 1,
      lastPoDate: d(2026, 11, 2).toISOString().slice(0, 10),
      avgLeadDays: 10,
      rejectionRate: 8,
      totalPOs: 2,
      spend: 1000,
      ytdSpend: 1000,
    });
    // Submitted and draft POs are not committed spend.
    expect(ops.get('c')).toMatchObject({ totalPOs: 0, spend: 0 });
    expect(
      vendorOperations(orders, receipts, evaluations, new Date(2027, 0, 5)).get('a'),
    ).toMatchObject({ spend: 1000, ytdSpend: 0 });
  });

  it('flags weak, blocked and concentrated vendors', () => {
    const risks = vendorRisks(vendors, orders, evaluations);
    expect(risks.map((r) => [r.vendorName, r.riskLevel])).toEqual([
      ['Alpha', 'high'],
      ['Gamma', 'high'],
    ]);
    expect(risks[0].issues).toEqual([
      'Quality score 50',
      'Rejection rate 8%',
      '100% of committed spend',
    ]);
  });

  it('lists approvals, onboarding, renewals and overdue reviews', () => {
    const a = pendingActions(vendors, orders, evaluations, contracts, now);
    expect(a.map((x) => x.actionType).sort()).toEqual([
      'approval',
      'contract_renewal',
      'onboarding',
      'review',
    ]);
    expect(a.find((x) => x.actionType === 'approval')?.priority).toBe('high');
  });

  it('merges activity newest first', () => {
    const act = vendorActivities(orders, receipts, evaluations, 3);
    expect(act.map((x) => x.id)).toEqual(['po-p4', 'po-p3', 'po-p1']);
  });
});
