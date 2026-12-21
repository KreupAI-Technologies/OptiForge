import { BadRequestException } from '@nestjs/common';
import { SparePartStockService } from '../../../src/modules/after-sales-service/services/spare-part-stock.service';
import {
  WarehouseStatus,
  WarehouseType,
} from '../../../src/modules/inventory/entities/warehouse.entity';

/** Spare-part stock comes from inventory balances; issues need a warehouse (GAP-23). */
describe('SparePartStockService', () => {
  const wh = (code: string, type = WarehouseType.MAIN) => ({
    id: `id-${code}`,
    warehouseCode: code,
    warehouseName: code,
    warehouseType: type,
    status: WarehouseStatus.ACTIVE,
  });
  const make = (opts: { balances?: any[]; warehouses?: any[] } = {}) => {
    const prisma = {
      stockBalance: {
        findMany: jest.fn(async ({ where }: any) =>
          (opts.balances ?? []).filter(
            (b) =>
              where.itemId.in.includes(b.itemId) &&
              (!where.warehouseId || where.warehouseId === b.warehouseId),
          ),
        ),
      },
    };
    const warehouses = {
      find: jest.fn(async () => opts.warehouses ?? []),
      findOne: jest.fn(
        async ({ where }: any) =>
          (opts.warehouses ?? []).find((w) =>
            where.some((c: any) => (c.id && c.id === w.id) || c.warehouseCode === w.warehouseCode),
          ) ?? null,
      ),
    };
    return new SparePartStockService(prisma as any, {} as any, {} as any, warehouses as any);
  };

  it('sums inventory on-hand for linked parts and reports unlinked parts as having no stock figure', async () => {
    const svc = make({
      balances: [
        { itemId: 'i1', warehouseId: 'w1', availableQuantity: '4' },
        { itemId: 'i1', warehouseId: 'w2', availableQuantity: '2.5' },
      ],
    });
    const rows = await svc.withStock([
      { id: 'p1', itemId: 'i1', stockLevel: 99 } as any,
      { id: 'p2', itemId: null, stockLevel: 99 } as any,
    ]);
    expect(rows.map((r) => [r.id, r.stockLevel, r.stockSource])).toEqual([
      ['p1', 6.5, 'inventory'],
      ['p2', null, 'unlinked'],
    ]);
    expect((await svc.onHand(['i1'], 'w2')).get('i1')).toBe(2.5);
  });

  it('defaults to the single main warehouse, else the single active one, else asks', async () => {
    expect(
      (await make({ warehouses: [wh('MAIN'), wh('VAN', WarehouseType.BRANCH)] }).resolveWarehouse())
        .warehouseCode,
    ).toBe('MAIN');
    expect(
      (await make({ warehouses: [wh('VAN', WarehouseType.BRANCH)] }).resolveWarehouse())
        .warehouseCode,
    ).toBe('VAN');
    await expect(make({ warehouses: [wh('A'), wh('B')] }).resolveWarehouse()).rejects.toThrow(
      /Choose the warehouse/,
    );
    await expect(make().resolveWarehouse()).rejects.toThrow(/no active warehouse/);
  });

  it('resolves a named warehouse by code and refuses an unknown or inactive one', async () => {
    const closed = { ...wh('OLD'), status: WarehouseStatus.CLOSED };
    const svc = make({ warehouses: [wh('A'), closed] });
    expect((await svc.resolveWarehouse('A')).id).toBe('id-A');
    await expect(svc.resolveWarehouse('ZZZ')).rejects.toBeInstanceOf(BadRequestException);
    await expect(svc.resolveWarehouse('OLD')).rejects.toThrow(/Closed/);
  });
});
