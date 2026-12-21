import {
  cpkOf,
  qualityDashboard,
  windowMetrics,
} from '../../../src/modules/quality/services/quality-dashboard';

const now = new Date('2026-12-19T12:00:00Z');

describe('quality dashboard', () => {
  it('computes Cpk from readings and spec limits', () => {
    expect(cpkOf([9.9, 10, 10.1, 10], 9.4, 10.6)).toBeCloseTo(2.45, 1);
    expect(cpkOf([10], 9, 11)).toBeNull();
    expect(cpkOf([9, 11], null, 11)).toBeNull();
  });

  it('computes window metrics from inspections', () => {
    const m = windowMetrics(
      [
        {
          id: 'a',
          result: 'Passed',
          lotQuantity: 100,
          acceptedQuantity: 98,
          reworkQuantity: 3,
          scrapQuantity: 2,
          sampleSize: 20,
          totalDefects: 1,
        },
        {
          id: 'b',
          result: 'Failed',
          lotQuantity: 100,
          acceptedQuantity: 90,
          scrapQuantity: 10,
          sampleSize: 20,
          totalDefects: 3,
        },
        { id: 'c', result: 'Pending' },
      ],
      [],
    );
    expect(m).toMatchObject({
      inspections: 3,
      passRate: 50,
      firstPassYield: 92.5,
      defectRate: 10,
      scrapRate: 6,
      cpk: null,
    });
  });

  it('builds SPC, Pareto, recent inspections and trends for the window', () => {
    const insp = [
      {
        id: 'i1',
        inspectionNumber: 'QI-1',
        itemCode: 'PN-1',
        result: 'Passed',
        completedAt: '2026-12-19T10:00:00Z',
        lotQuantity: 10,
        acceptedQuantity: 10,
      },
      {
        id: 'i2',
        inspectionNumber: 'QI-2',
        itemCode: 'PN-2',
        result: 'Failed',
        completedAt: '2026-12-19T11:00:00Z',
        lotQuantity: 10,
        acceptedQuantity: 5,
      },
      {
        id: 'old',
        result: 'Passed',
        completedAt: '2026-12-18T06:00:00Z',
        lotQuantity: 10,
        acceptedQuantity: 10,
      },
    ];
    const res = [
      {
        id: 'r1',
        inspectionId: 'i1',
        parameterCode: 'LEN',
        parameterName: 'Length',
        numericValue: 100.1,
        lowerSpecLimit: 99,
        upperSpecLimit: 101,
        measurementTime: '2026-12-19T10:00:00Z',
      },
      {
        id: 'r2',
        inspectionId: 'i2',
        parameterCode: 'LEN',
        parameterName: 'Length',
        numericValue: 101.5,
        lowerSpecLimit: 99,
        upperSpecLimit: 101,
        hasDefect: true,
        defectType: 'Oversize',
        measurementTime: '2026-12-19T11:00:00Z',
      },
      {
        id: 'r3',
        inspectionId: 'i2',
        parameterCode: 'COL',
        defectType: 'Scratch',
        hasDefect: true,
        defectCount: 2,
      },
    ];
    const d = qualityDashboard(insp, res, 24, undefined, now);
    expect(d.inspectionCount).toBe(2);
    expect(d.spc.parameter).toBe('LEN');
    expect(d.spc.points.map((p) => p.value)).toEqual([100.1, 101.5]);
    expect(d.spc.specLimits).toEqual({ lsl: 99, usl: 101 });
    expect(d.pareto[0]).toMatchObject({ category: 'Scratch', count: 2 });
    expect(d.inspections[0]).toMatchObject({
      inspectionNumber: 'QI-2',
      status: 'fail',
      defects: ['Oversize', 'Scratch'],
    });
    const fpy = d.metrics.find((m) => m.id === 'firstPassYield');
    expect(fpy).toMatchObject({ value: 75, previous: 100, trend: 'down', status: 'critical' });
  });
});
