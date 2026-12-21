import {
  accuracyRow,
  accuracyScore,
  estimatorPerformance,
  summariseAccuracy,
  variancePct,
  EstimateFacts,
} from '../../src/modules/estimation/services/estimate-measures';

const est = (o: Partial<EstimateFacts>): EstimateFacts => ({
  id: 'e1',
  estimateNumber: 'EST-1',
  estimateType: 'Detailed',
  createdBy: 'asha',
  createdAt: '2026-03-01T00:00:00Z',
  approvedAt: '2026-03-05T00:00:00Z',
  materialCost: 60000,
  laborCost: 30000,
  overheadCost: 10000,
  otherCost: 0,
  totalCost: 100000,
  ...o,
});

describe('estimate measures', () => {
  it('variance and score', () => {
    expect(variancePct(100, 110)).toBe(10);
    expect(variancePct(0, 50)).toBeNull();
    expect(accuracyScore(-8)).toBe(92);
    expect(accuracyScore(150)).toBe(0);
    expect(accuracyScore(null)).toBeNull();
  });

  it('compares an estimate with the project actuals, leaving equipment and subcontract out', () => {
    const r = accuracyRow(est({ otherCost: 20000, totalCost: 120000 }), {
      material: 66000,
      labour: 27000,
      overhead: 12000,
    });
    expect(r.estimatedTotal).toBe(100000);
    expect(r.actualTotal).toBe(105000);
    expect(r.totalVariancePct).toBe(5);
    expect(r.accuracyScore).toBe(95);
    expect(r.materialVariancePct).toBe(10);
    expect(r.laborVariancePct).toBe(-10);
    expect(r.overheadVariancePct).toBe(20);
  });

  it('summarises by type, estimator and month', () => {
    const a = accuracyRow(est({}), { material: 60000, labour: 30000, overhead: 10000 });
    const b = accuracyRow(est({ id: 'e2', createdBy: 'ravi', createdAt: '2026-04-02T00:00:00Z' }), {
      material: 80000,
      labour: 30000,
      overhead: 10000,
    });
    const s = summariseAccuracy([a, b]);
    expect(s.measured).toBe(2);
    expect(s.averageAccuracy).toBe(90);
    expect(s.byEstimator.map((x) => x.estimatorName)).toEqual(['asha', 'ravi']);
    expect(s.trend.map((x) => x.month)).toEqual(['2026-03', '2026-04']);
    expect(summariseAccuracy([]).averageAccuracy).toBe(0);
  });

  it('computes estimator performance from outcomes, approvals, accuracy and margins', () => {
    const rows = estimatorPerformance(
      [
        est({}),
        est({ id: 'e2' }),
        est({ id: 'e3', approvedAt: null }),
        est({ id: 'e4', createdBy: 'ravi' }),
      ],
      new Map([
        ['e1', { estimateId: 'e1', status: 'Won', estimatedAmount: 100000, actualAmount: 95000 }],
        ['e2', { estimateId: 'e2', status: 'Lost', estimatedAmount: 100000 }],
      ]),
      new Map([['e1', 96]]),
      new Map([
        ['e1', 20],
        ['e2', 10],
      ]),
      { year: 2026, month: null },
    );
    const asha = rows.find((r) => r.estimatorName === 'asha')!;
    expect(asha.totalEstimates).toBe(3);
    expect(asha.winRate).toBe(50);
    expect(asha.totalWonValue).toBe(95000);
    expect(asha.averageTurnaroundDays).toBe(4);
    expect(asha.averageAccuracy).toBe(96);
    expect(asha.averageMargin).toBe(15);
    const ravi = rows.find((r) => r.estimatorName === 'ravi')!;
    expect(ravi.winRate).toBe(0);
    expect(ravi.averageAccuracy).toBeNull();
    expect(rows[0].estimatorName).toBe('asha');
  });
});
