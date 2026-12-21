import {
  inspectorPerformance,
  ncrBySeverity,
  qualityKpis,
  qualityTrend,
  supplierQuality,
} from '../../../src/modules/procurement/services/quality-insights';

const now = new Date('2026-12-19T12:00:00Z');
const d = (n: number) => new Date(now.getTime() - n * 86_400_000).toISOString();
const ins = [
  {
    supplierId: 's1',
    supplier: 'Alpha',
    quantity: 100,
    result: 'pass',
    defectsFound: 1,
    inspector: 'Asha',
    dueDate: d(5).slice(0, 10),
    createdAt: d(10),
    updatedAt: d(8),
  },
  {
    supplierId: 's1',
    supplier: 'Alpha',
    quantity: 100,
    result: 'fail',
    defectsFound: 9,
    inspector: 'Asha',
    dueDate: d(3).slice(0, 10),
    createdAt: d(4),
    updatedAt: d(0),
  },
  {
    supplierId: 's2',
    supplier: 'Beta',
    quantity: 50,
    result: 'pass',
    defectsFound: 0,
    inspector: 'Ravi',
    createdAt: d(120),
    updatedAt: d(100),
  },
  {
    supplierId: 's2',
    supplier: 'Beta',
    quantity: 10,
    status: 'pending',
    dueDate: d(1).slice(0, 10),
    createdAt: d(2),
    updatedAt: d(2),
  },
  {
    supplierId: 's2',
    supplier: 'Beta',
    quantity: 10,
    status: 'rejected',
    createdAt: d(2),
    updatedAt: d(2),
  },
];
const ncrs = [
  {
    supplierId: 's1',
    supplier: 'Alpha',
    severity: 'major',
    status: 'open',
    quantityAffected: 9,
    createdAt: d(0),
  },
  {
    supplierId: 's3',
    supplier: 'Gamma',
    severity: 'minor',
    status: 'closed',
    quantityAffected: 2,
    createdAt: d(20),
    closedAt: d(10),
  },
];

describe('quality insights', () => {
  it('computes 90-day pass/defect rates against the 90 days before, and queue and NCR figures', () => {
    const k = qualityKpis(ins, ncrs, now);
    expect(k.current).toEqual({ inspections: 2, passed: 1, passRate: 50, defectRate: 5 });
    expect(k.previous).toEqual({ inspections: 1, passed: 1, passRate: 100, defectRate: 0 });
    expect(k).toMatchObject({
      completedToday: 1,
      pending: 1,
      overdue: 1,
      avgDaysToInspect: 3,
      openNcrs: 1,
      openNcrQuantity: 9,
      avgNcrCloseDays: 10,
    });
  });

  it('trends by completion month', () => {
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
    const t = qualityTrend(ins, now, labels, 1);
    expect(t).toEqual([{ month: 'Dec', passRate: 50, defectRate: 5, inspections: 2 }]);
  });

  it('scores suppliers worst first and counts open NCRs, including suppliers with only open NCRs', () => {
    const s = supplierQuality(ins, ncrs);
    expect(s.map((x) => [x.supplier, x.passRate, x.openNcrs])).toEqual([
      ['Alpha', 50, 1],
      ['Beta', 100, 0],
    ]);
    const withOpen = supplierQuality(ins, [
      ...ncrs,
      { supplierId: 's4', supplier: 'Delta', severity: 'minor', status: 'open' },
    ]);
    expect(withOpen[withOpen.length - 1]).toMatchObject({
      supplier: 'Delta',
      passRate: null,
      openNcrs: 1,
    });
  });

  it('reports inspector throughput, on-time and fail rates', () => {
    expect(inspectorPerformance(ins)).toEqual([
      { inspector: 'Asha', completed: 2, onTimeRate: 50, failRate: 50 },
      { inspector: 'Ravi', completed: 1, onTimeRate: null, failRate: 0 },
    ]);
  });

  it('groups NCRs by severity', () => {
    expect(ncrBySeverity(ncrs).map((x) => [x.name, x.value])).toEqual([
      ['major', 1],
      ['minor', 1],
    ]);
  });
});
