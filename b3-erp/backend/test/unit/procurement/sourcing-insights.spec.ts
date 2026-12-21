import {
  categoryRisk,
  categorySpend,
  latestScores,
  opportunityPipeline,
  quarterlySavings,
  strategySummary,
  supplierConsolidation,
  topSuppliers,
} from '../../../src/modules/procurement/services/sourcing-insights';

const now = new Date('2026-12-19T00:00:00Z');
const cat = (id?: string | null) =>
  id === 'v1' || id === 'v2' ? 'Steel' : id === 'v3' ? 'Logistics' : 'Unassigned vendor';
const orders = [
  { vendorId: 'v1', totalAmount: 600, status: 'Approved', poDate: '2026-11-01' },
  { vendorId: 'v3', totalAmount: 400, status: 'Approved', poDate: '2026-06-01' },
  { vendorId: 'v1', totalAmount: 300, status: 'Approved', poDate: '2025-06-01' },
  { vendorId: 'v2', totalAmount: 200, status: 'Approved', poDate: '2025-05-01' },
  { vendorId: 'v3', totalAmount: 999, status: 'Draft', poDate: '2026-11-01' },
  { vendorId: 'v4', totalAmount: 50, status: 'Approved', poDate: '2023-01-01' },
];

describe('sourcing insights', () => {
  it('splits category spend into the last 12 months and the 12 before, with category budgets', () => {
    const rows = categorySpend(
      orders,
      cat,
      [
        { name: 'steel', budgetType: 'category', budget: 1000 },
        { name: 'Steel', budgetType: 'department', budget: 5 },
      ],
      now,
    );
    expect(rows).toEqual([
      {
        category: 'Steel',
        current: 600,
        previous: 500,
        budget: 1000,
        variance: 20,
        trend: 'up',
        suppliersBefore: 2,
        suppliersNow: 1,
      },
      {
        category: 'Logistics',
        current: 400,
        previous: 0,
        budget: null,
        variance: null,
        trend: 'stable',
        suppliersBefore: 0,
        suppliersNow: 1,
      },
    ]);
  });

  it('counts distinct suppliers per window, ignoring drafts and older orders', () => {
    expect(supplierConsolidation(orders, now)).toEqual({ before: 2, now: 2, reduction: 0 });
    expect(supplierConsolidation([], now)).toEqual({ before: 0, now: 0, reduction: null });
  });

  it('summarises strategies without cancelled ones', () => {
    const s = strategySummary([
      { status: 'active', spendUnderManagement: 1000, targetSavings: 100, achievedSavings: 50 },
      { status: 'on_hold', spendUnderManagement: 500, targetSavings: 100, achievedSavings: 0 },
      {
        status: 'cancelled',
        spendUnderManagement: 9999,
        targetSavings: 9999,
        achievedSavings: 9999,
      },
    ]);
    expect(s).toMatchObject({
      spendUnderManagement: 1500,
      targetSavings: 200,
      achievedSavings: 50,
      achievement: 25,
      active: 1,
      underReview: 1,
    });
  });

  it('buckets savings by quarter of end date, else start date', () => {
    const q = quarterlySavings(
      [
        { targetSavings: 100, actualSavings: 80, status: 'completed', endDate: '2026-11-10' },
        { targetSavings: 50, actualSavings: 0, status: 'active', startDate: '2026-02-01' },
        { targetSavings: 70, actualSavings: 70, status: 'cancelled', endDate: '2026-11-10' },
      ],
      now,
    );
    expect(q.map((r) => r.quarter)).toEqual([
      'Q4 2025',
      'Q1 2026',
      'Q2 2026',
      'Q3 2026',
      'Q4 2026',
    ]);
    expect(q[4]).toEqual({ quarter: 'Q4 2026', target: 100, actual: 80 });
    expect(q[1]).toEqual({ quarter: 'Q1 2026', target: 50, actual: 0 });
  });

  it('counts the opportunity pipeline, realised stage by realised savings', () => {
    const p = opportunityPipeline([
      { status: 'identified', potentialSavings: 10 },
      { status: 'identified', potentialSavings: 5 },
      { status: 'realized', potentialSavings: 0, realizedSavings: 40 },
    ]);
    expect(p).toEqual([
      { stage: 'identified', count: 2, value: 15 },
      { stage: 'evaluating', count: 0, value: 0 },
      { stage: 'implementing', count: 0, value: 0 },
      { stage: 'realized', count: 1, value: 40 },
    ]);
  });

  it('rates category risk from spend share and latest evaluation scores', () => {
    const scores = latestScores([
      { vendorId: 'v1', evaluationDate: '2026-01-01', overallScore: 90 },
      { vendorId: 'v1', evaluationDate: '2026-10-01', overallScore: 40 },
    ]);
    expect(scores.get('v1')).toBe(40);
    const spend = categorySpend(orders, cat, [], now);
    const risk = categoryRisk(
      spend,
      new Map([
        ['Steel', ['v1', 'v2']],
        ['Logistics', ['v3']],
      ]),
      scores,
    );
    expect(risk).toEqual([
      {
        category: 'Steel',
        value: 600,
        impact: 60,
        probability: 60,
        evaluatedVendors: 1,
        quadrant: 'high',
      },
      {
        category: 'Logistics',
        value: 400,
        impact: 40,
        probability: null,
        evaluatedVendors: 0,
        quadrant: 'unassessed',
      },
    ]);
  });

  it('lists top suppliers by 12-month spend with score and live contracts', () => {
    const top = topSuppliers(
      orders,
      new Map([['v1', 'Acme']]),
      new Map([['v1', 72.4]]),
      new Map([['v1', 2]]),
      now,
    );
    expect(top).toEqual([
      { vendorId: 'v1', supplier: 'Acme', spend: 600, score: 72, contracts: 2 },
      { vendorId: 'v3', supplier: 'v3', spend: 400, score: null, contracts: 0 },
    ]);
  });
});
