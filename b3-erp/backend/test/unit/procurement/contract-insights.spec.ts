import {
  contractInsights,
  type ContractRow,
} from '../../../src/modules/procurement/services/contract-insights';

const today = new Date('2026-12-19T00:00:00Z');
const c = (over: Partial<ContractRow>): ContractRow => ({
  id: 'c1',
  contractNumber: 'VC-1',
  title: 'Steel supply',
  status: 'active',
  vendorId: 'v1',
  vendorName: 'Acme',
  startDate: '2026-01-01',
  endDate: '2027-12-31',
  totalValue: 1000,
  paymentTerms: 'Net 30',
  autoRenewal: false,
  renewalNoticeDays: 30,
  approvedAt: '2026-01-05',
  department: 'Production',
  createdAt: '2026-01-01T00:00:00Z',
  lifecycleHistory: [
    { action: 'created', at: '2026-01-01T00:00:00Z', by: 'a' },
    { action: 'approved', at: '2026-01-05T00:00:00Z', by: 'b' },
  ],
  ...over,
});

describe('contract insights', () => {
  const pos = [
    { vendorId: 'v1', poDate: '2026-06-01', totalAmount: 300 },
    { vendorId: 'v1', poDate: '2025-06-01', totalAmount: 999 }, // before the contract
    { vendorId: 'v2', poDate: '2026-06-01', totalAmount: 5000 },
  ];

  it('measures spend under contract and passes a clean contract', () => {
    const o = contractInsights([c({})], pos, today);
    expect(o.perContract[0]).toMatchObject({
      orderedValue: 300,
      poCount: 1,
      utilization: 30,
      compliance: 100,
      risk: 'low',
      issues: [],
    });
    expect(o.analytics).toMatchObject({ averageUtilization: 30, averageApprovalDays: 4 });
  });

  it('flags failed checks with risk from the worst one', () => {
    const o = contractInsights(
      [
        c({
          id: 'c2',
          contractNumber: 'VC-2',
          vendorId: 'v2',
          approvedAt: null,
          endDate: '2027-01-10',
          paymentTerms: '',
        }),
        c({
          id: 'c3',
          contractNumber: 'VC-3',
          vendorId: 'v9',
          endDate: '2026-12-01',
          startDate: '2026-01-01',
          department: null,
        }),
        c({
          id: 'c4',
          contractNumber: 'VC-4',
          status: 'expired',
          lifecycleHistory: [{ action: 'renewed', at: '2026-03-01', by: 'x' }],
        }),
      ],
      pos,
      today,
    );
    const v2 = o.perContract.find((p) => p.id === 'c2')!;
    expect(v2.issues.map((i) => i.key)).toEqual([
      'unapproved',
      'overConsumed',
      'noticeOpen',
      'noPaymentTerms',
    ]);
    expect(v2).toMatchObject({ risk: 'high', utilization: 500, compliance: 43 });
    const v3 = o.perContract.find((p) => p.id === 'c3')!;
    expect(v3.issues.map((i) => i.key)).toEqual(['pastEnd', 'lowUse', 'noDepartment']);
    expect(o.perContract.find((p) => p.id === 'c4')).toMatchObject({
      live: false,
      compliance: null,
      risk: null,
    });
    expect(o.summary).toMatchObject({ live: 2, highRisk: 2, endingIn30Days: 1 });
    expect(o.issueSummary.find((i) => i.key === 'pastEnd')).toMatchObject({
      contracts: 1,
      contractNumbers: ['VC-3'],
    });
    expect(o.renewals.map((r) => r.contractNumber)).toEqual(['VC-3', 'VC-2']);
    expect(o.valueByDepartment).toEqual([
      { department: 'Production', value: 1000 },
      { department: 'Unassigned', value: 1000 },
    ]);
    expect(o.analytics.renewalRate).toBe(100);
    expect(o.audit[0]).toMatchObject({ contractNumber: 'VC-4', action: 'renewed' });
  });
});
