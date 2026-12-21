import {
  EVALUATION_WEIGHTS,
  scorecardOverview,
  tierFor,
  type EvaluationInput,
} from '../../../src/modules/procurement/services/scorecard-insights';

const today = new Date('2026-12-19T00:00:00Z');
const ev = (over: Partial<EvaluationInput>): EvaluationInput => ({
  id: 'e',
  vendorId: 'v1',
  vendorName: 'Acme Steel',
  vendorCode: 'V-001',
  vendorCategory: 'Raw Materials',
  evaluationNumber: 'VE-1',
  evaluationDate: '2026-12-01',
  status: 'Approved',
  qualityScore: 90,
  deliveryScore: 80,
  priceScore: 70,
  responsivenessScore: 60,
  complianceScore: 100,
  overallScore: 80,
  performanceGrade: 'B',
  actionItems: [],
  ...over,
});

describe('scorecard insights', () => {
  it('weights add to 100 and tiers follow grade bands', () => {
    expect(Object.values(EVALUATION_WEIGHTS).reduce((a, b) => a + b, 0)).toBe(100);
    expect([tierFor(95), tierFor(85), tierFor(72), tierFor(40)]).toEqual([
      'platinum',
      'gold',
      'silver',
      'bronze',
    ]);
  });

  it('uses the latest final evaluation, trend vs the one before, drafts only when nothing is final', () => {
    const o = scorecardOverview(
      [
        ev({ id: 'a', overallScore: 80, evaluationDate: '2026-12-01' }),
        ev({ id: 'b', overallScore: 70, evaluationDate: '2026-09-01' }),
        ev({ id: 'c', overallScore: 99, evaluationDate: '2026-12-10', status: 'Draft' }),
        ev({
          id: 'd',
          vendorId: 'v2',
          vendorName: 'Bolt',
          vendorCode: 'V-002',
          overallScore: 92,
          status: 'Draft',
          vendorCategory: 'Fasteners',
        }),
        ev({ id: 'x', vendorId: 'v3', vendorName: 'Gone', status: 'Rejected' }),
      ],
      [
        {
          vendorCode: 'V-001',
          vendorName: 'Acme Steel',
          overallScore: 10,
          qualityScore: 0,
          deliveryScore: 0,
          costScore: 0,
          serviceScore: 0,
          status: 'active',
        },
        {
          vendorCode: 'V-009',
          vendorName: 'Manual Co',
          category: 'Fasteners',
          overallScore: 65,
          qualityScore: 60,
          deliveryScore: 70,
          costScore: 65,
          serviceScore: 60,
          lastEvaluated: '2026-03-01',
          status: 'active',
        },
      ],
      today,
    );
    expect(
      o.suppliers.map((s) => [
        s.rank,
        s.vendorName,
        s.overallScore,
        s.trend,
        s.provisional,
        s.source,
      ]),
    ).toEqual([
      [1, 'Bolt', 92, 'new', true, 'evaluation'],
      [2, 'Acme Steel', 80, 'up', false, 'evaluation'],
      [3, 'Manual Co', 65, 'new', true, 'scorecard'],
    ]);
    expect(o.summary).toMatchObject({
      suppliers: 3,
      evaluated: 2,
      provisional: 2,
      belowThreshold: 1,
      improving: 1,
      reviewDue: 1,
    });
    expect(o.tiers).toEqual([
      { tier: 'platinum', count: 1 },
      { tier: 'gold', count: 1 },
      { tier: 'silver', count: 0 },
      { tier: 'bronze', count: 1 },
    ]);
    expect(o.categories[0]).toMatchObject({
      category: 'Raw Materials',
      suppliers: 1,
      averageScore: 80,
    });
    expect(o.categories[1]).toMatchObject({
      category: 'Fasteners',
      suppliers: 2,
      topSupplier: 'Bolt',
      topScore: 92,
    });
    expect(o.needsPlan).toEqual([{ vendorName: 'Manual Co', overallScore: 65, vendorId: null }]);
    expect(o.criteria.find((c) => c.key === 'quality')).toMatchObject({ weight: 30, average: 90 });
    expect(o.pendingApproval.map((p) => p.id)).toEqual(['c', 'd']);
  });

  it('builds quarterly history and lists open action items', () => {
    const o = scorecardOverview(
      [
        ev({
          id: 'a',
          overallScore: 80,
          evaluationDate: '2026-11-15',
          actionItems: [
            { action: 'Fix packaging', assignedTo: 'QA', dueDate: '2026-12-01', status: 'Open' },
            { action: 'Calibrate gauge', dueDate: '2027-01-15', status: 'In Progress' },
            { action: 'Old item', status: 'Completed' },
          ],
        }),
        ev({ id: 'b', overallScore: 60, evaluationDate: '2026-08-10' }),
      ],
      [],
      today,
    );
    expect(o.history.map((h) => h.quarter)).toEqual([
      '2025 Q4',
      '2026 Q1',
      '2026 Q2',
      '2026 Q3',
      '2026 Q4',
    ]);
    expect(o.history[4]).toMatchObject({ evaluations: 1, overall: 80 });
    expect(o.history[3]).toMatchObject({ evaluations: 1, overall: 60 });
    expect(o.history[0].overall).toBeNull();
    expect(o.actions.map((a) => [a.action, a.overdue])).toEqual([
      ['Fix packaging', true],
      ['Calibrate gauge', false],
    ]);
    expect(o.summary).toMatchObject({ openActions: 2, overdueActions: 1 });
  });
});
