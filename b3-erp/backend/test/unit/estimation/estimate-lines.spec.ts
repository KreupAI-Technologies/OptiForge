/**
 * Estimate lines from the draft screens leave required columns blank: the
 * service fills them, and only a draft or rejected estimate's lines change.
 */
import {
  CostEstimateService,
  estimateLine,
} from '../../../src/modules/estimation/services/cost-estimate.service';
import { CostEstimateStatus } from '../../../src/modules/estimation/entities/cost-estimate.entity';

describe('estimate lines', () => {
  it('fills required columns the screens leave blank', () => {
    const line = estimateLine(
      { id: 'client-id', description: 'Hob', quantity: 2, unitCost: 50 } as any,
      'e1',
      2,
    );
    expect(line).toMatchObject({
      costEstimateId: 'e1',
      itemNumber: '3',
      category: 'General',
      unit: 'Unit',
      costType: 'Material',
      totalCost: 100,
    });
    expect((line as any).id).toBeUndefined();
    expect(
      estimateLine({ costType: 'Labor', totalCost: 7, category: 'Install' } as any, 'e1').costType,
    ).toBe('Labor');
    expect(estimateLine({ costType: 'Bogus' } as any, 'e1').costType).toBe('Material');
  });

  function service(status: CostEstimateStatus) {
    const estimates: any = {
      findOne: jest.fn(async () => ({ id: 'e1', estimateNumber: 'EST-1', status })),
    };
    const items: any = {
      delete: jest.fn(async () => ({})),
      create: jest.fn((x: object) => x),
      save: jest.fn(async (x: unknown) => x),
    };
    const svc = new CostEstimateService(estimates, items, {} as any);
    jest.spyOn(svc as any, 'recalculateTotals').mockResolvedValue(undefined);
    return { svc, items };
  }

  it('replaces the lines of a draft', async () => {
    const { svc, items } = service(CostEstimateStatus.DRAFT);
    const saved: any[] = await svc.updateItems('e1', [
      { description: 'A', quantity: 1, unitCost: 10 } as any,
    ]);
    expect(items.delete).toHaveBeenCalledWith({ costEstimateId: 'e1' });
    expect(saved[0]).toMatchObject({ itemNumber: '1', totalCost: 10 });
  });

  it('refuses to change a submitted estimate', async () => {
    const { svc, items } = service(CostEstimateStatus.PENDING_APPROVAL);
    await expect(svc.updateItems('e1', [])).rejects.toThrow(/new version/);
    expect(items.delete).not.toHaveBeenCalled();
  });
});
