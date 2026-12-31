import { CostEstimateService } from '../../../src/modules/estimation/services/cost-estimate.service';

describe('estimate totals after an edit', () => {
  const lines = [
    { costType: 'Material', totalCost: '800' },
    { costType: 'Overhead', totalCost: '200' },
  ];

  function service(rows: object[], stored: object = {}) {
    const row: any = { id: 'e1', companyId: 'c1', contingencyPercentage: 0, ...stored };
    const estimates: any = {
      findOne: jest.fn().mockResolvedValue(row),
      save: jest.fn(async (r: any) => r),
      update: jest.fn(async (_id: string, r: any) => Object.assign(row, r)),
    };
    const items: any = {
      countBy: jest.fn().mockResolvedValue(rows.length),
      find: jest.fn().mockResolvedValue(rows),
    };
    return { svc: new CostEstimateService(estimates, items, {} as any), row };
  }

  it('adds the overhead percentages on all lines, then the margin', async () => {
    const { svc, row } = service(lines);
    await svc.update('c1', 'e1', {
      contingencyPercentage: 10,
      manufacturingOverheadPercent: 15,
      administrativeOverheadPercent: 5,
      totalCost: 1,
    } as any);
    expect(row).toMatchObject({ directCost: 800, indirectCost: 400, contingency: 120 });
    expect(row.totalCost).toBeCloseTo(1320);
  });

  it('leaves the total of an estimate without the percentages as it was', async () => {
    const { svc, row } = service(lines, { contingencyPercentage: 5 });
    await svc.update('c1', 'e1', { title: 'New name' });
    expect(row.totalCost).toBeCloseTo(1050);
  });

  it('keeps the given total when there are no lines', async () => {
    const { svc, row } = service([], { totalCost: 500 });
    await svc.update('c1', 'e1', { title: 'New name' });
    expect(row.totalCost).toBe(500);
  });
});
