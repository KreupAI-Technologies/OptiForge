import { StockLocationService } from '../../../src/modules/inventory/services/stock-location.service';
import { WarehouseTaskService } from '../../../src/modules/inventory/services/warehouse-task.service';

describe('stock locations: clearing fields and bin stock', () => {
  it('an edit that sends null or empty clears optional fields', async () => {
    const row: any = {
      id: 'l1',
      locationCode: 'A-01',
      zone: 'Z1',
      maxCapacity: 100,
      fixedItemId: 'I1',
      bin: 'B1',
    };
    const repo = {
      findOne: jest.fn().mockResolvedValue(row),
      save: jest.fn(async (r) => r),
    };
    const service = new StockLocationService(repo as any, {} as any);
    await service.update('l1', {
      zone: null,
      maxCapacity: null,
      fixedItemId: '',
      locationName: 'A 01',
    } as any);
    const saved = repo.save.mock.calls[0][0];
    expect(saved).toMatchObject({
      zone: null,
      maxCapacity: null,
      fixedItemId: null,
      bin: 'B1',
      locationName: 'A 01',
    });
  });

  const tasks = (binStock: any) =>
    new WarehouseTaskService({} as any, binStock, {} as any, {} as any, {} as any, {} as any);

  it('one location lists all its stock; the unfiltered list stays capped', async () => {
    const binStock = { find: jest.fn().mockResolvedValue([]) };
    const service = tasks(binStock);
    await service.binStockList({ locationId: 'l1' });
    expect(binStock.find.mock.calls[0][0].take).toBeUndefined();
    expect(binStock.find.mock.calls[0][0].where.locationId).toBe('l1');
    await service.binStockList({});
    expect(binStock.find.mock.calls[1][0].take).toBe(1000);
  });

  it('summarises items and quantity per location', async () => {
    const qb: any = {
      select: jest.fn(() => qb),
      addSelect: jest.fn(() => qb),
      where: jest.fn(() => qb),
      andWhere: jest.fn(() => qb),
      groupBy: jest.fn(() => qb),
      getRawMany: jest.fn().mockResolvedValue([{ locationId: 'l1', items: '2', quantity: '15.5' }]),
    };
    const service = tasks({ createQueryBuilder: () => qb });
    expect(await service.binStockSummary('w1')).toEqual([
      { locationId: 'l1', items: 2, quantity: 15.5 },
    ]);
    expect(qb.andWhere).toHaveBeenCalledWith('b.warehouseId = :warehouseId', { warehouseId: 'w1' });
  });
});
