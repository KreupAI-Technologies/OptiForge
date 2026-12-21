import {
  finishedGoodsRate,
  goodQuantity,
  pendingIssues,
} from '../../../src/modules/workflow/services/work-order-stock';
import { WorkOrderStockService } from '../../../src/modules/workflow/services/work-order-stock.service';

const line = (over: any = {}) => ({
  id: 'l1',
  itemId: 'i1',
  itemCode: 'RM-1',
  itemName: 'Steel',
  itemType: 'Required',
  requiredQuantity: '10',
  issuedQuantity: '4',
  uom: 'KG',
  warehouseId: null,
  ...over,
});

describe('work order stock rules', () => {
  it('issues what is still needed from the line or order warehouse', () => {
    const r = pendingIssues(
      [
        line(),
        line({ id: 'l2', itemCode: 'RM-2', warehouseId: 'w2', issuedQuantity: 0 }),
        line({ id: 'l3', itemCode: 'BP-1', itemType: 'By-Product' }),
        line({ id: 'l4', itemCode: 'RM-4', issuedQuantity: 10 }),
      ],
      'w1',
    );
    expect(r.issue.map((l) => [l.itemCode, l.quantity, l.warehouseId])).toEqual([
      ['RM-1', 6, 'w1'],
      ['RM-2', 10, 'w2'],
    ]);
    expect(r.noWarehouse).toEqual([]);
    expect(pendingIssues([line()], null).noWarehouse).toEqual(['RM-1']);
  });

  it('takes accepted, else produced less rejected, else planned', () => {
    expect(goodQuantity({ acceptedQuantity: 8, producedQuantity: 10 })).toBe(8);
    expect(goodQuantity({ producedQuantity: 10, rejectedQuantity: 3 })).toBe(7);
    expect(goodQuantity({ plannedQuantity: 5 })).toBe(5);
  });

  it('costs output at issued material value, else standard cost', () => {
    expect(finishedGoodsRate(1000, 8, 50)).toEqual({ rate: 125, basis: 'materials' });
    expect(finishedGoodsRate(0, 8, 50)).toEqual({ rate: 50, basis: 'standard' });
    expect(finishedGoodsRate(0, 8, 0)).toEqual({ rate: 0, basis: 'none' });
  });
});

describe('WorkOrderStockService', () => {
  function setup(wo: any, items: any[], existing: any = null, issued: any[] = []) {
    const updates: any[] = [];
    const repos: Record<string, any> = {
      WorkOrder: {
        findOne: jest.fn(async () => wo),
        update: jest.fn(async (_w: any, p: any) => updates.push(['wo', p])),
      },
      WorkOrderItem: {
        find: jest.fn(async () => items),
        update: jest.fn(async (w: any, p: any) => updates.push(['item', w.id, p])),
      },
      Item: { findOne: jest.fn(async () => ({ standardCost: 40 })) },
    };
    const dataSource: any = { getRepository: (e: any) => repos[e.name] };
    const prisma: any = {
      stockEntry: {
        findFirst: jest.fn(async () => existing),
        findMany: jest.fn(async () => issued),
      },
    };
    const created: any[] = [];
    const stockEntries: any = {
      create: jest.fn(async (dto: any) => {
        created.push(dto);
        return { id: `e${created.length}`, entryNumber: `PI-${created.length}` };
      }),
      submit: jest.fn(async () => ({})),
      post: jest.fn(async () => ({})),
      cancel: jest.fn(async () => ({})),
    };
    const balances: any = {
      reserveStock: jest.fn(async (_i: string, _w: string, q: number) => ({
        success: q <= 5,
        shortage: Math.max(q - 5, 0),
      })),
      releaseStock: jest.fn(async () => undefined),
    };
    const eventBus: any = { emitStockReserved: jest.fn(), emitReservationShortage: jest.fn() };
    const notifications: any = { notifyTeam: jest.fn(async () => undefined) };
    const svc = new WorkOrderStockService(
      dataSource,
      prisma,
      stockEntries,
      balances,
      eventBus,
      notifications,
    );
    return { svc, created, updates, stockEntries, balances, eventBus, notifications };
  }

  const wo = {
    id: 'wo1',
    workOrderNumber: 'WO-1',
    sourceWarehouseId: 'w1',
    targetWarehouseId: 'fg',
    itemId: 'fg1',
    itemCode: 'FG-1',
    itemName: 'Pump',
    uom: 'PCS',
    producedQuantity: 4,
    rejectedQuantity: 0,
    customFields: {},
  };

  it('holds what is free and reports the shortfall', async () => {
    const { svc, updates, eventBus } = setup({ ...wo }, [line({ issuedQuantity: 0 })]);
    const r = await svc.reserve('wo1', 'u1');
    expect(r.reserved).toEqual([{ itemId: 'i1', warehouseId: 'w1', quantity: 5 }]);
    expect(r.shortages).toEqual([{ itemId: 'i1', itemCode: 'RM-1', shortage: 5 }]);
    expect(updates[0][1].customFields.materialReservations).toHaveLength(1);
    expect(eventBus.emitReservationShortage).toHaveBeenCalled();
  });

  it('issues the real lines, releases the hold and records issued quantities', async () => {
    const held = {
      ...wo,
      customFields: { materialReservations: [{ itemId: 'i1', warehouseId: 'w1', quantity: 5 }] },
    };
    const { svc, created, updates, balances } = setup(held, [line()]);
    const r = await svc.issue('wo1', 'u1');
    expect(r.posted).toEqual(['PI-1']);
    expect(created[0]).toMatchObject({
      fromWarehouseId: 'w1',
      referenceType: 'Work Order',
      referenceId: 'wo1',
    });
    expect(created[0].lines).toEqual([
      expect.objectContaining({ itemCode: 'RM-1', quantity: 6, uom: 'KG' }),
    ]);
    expect(balances.releaseStock).toHaveBeenCalledWith('i1', 'w1', 5);
    expect(updates.find((u) => u[0] === 'item')[2]).toMatchObject({
      issuedQuantity: 10,
      pendingQuantity: 0,
      isMaterialIssued: true,
    });
  });

  it('cancels a failed issue and tells the planners', async () => {
    const { svc, stockEntries, notifications } = setup({ ...wo }, [line()]);
    stockEntries.post.mockRejectedValueOnce(new Error('Insufficient stock'));
    const r = await svc.issue('wo1', 'u1');
    expect(r.failed).toEqual(['RM-1']);
    expect(stockEntries.cancel).toHaveBeenCalledWith('e1');
    expect(notifications.notifyTeam).toHaveBeenCalledWith(
      'production_planning',
      expect.objectContaining({ message: expect.stringContaining('Insufficient stock') }),
    );
  });

  it('receives output once, at the issued material cost', async () => {
    const { svc, created } = setup({ ...wo }, [], null, [
      { lines: [{ amount: '600' }, { amount: '400' }] },
    ]);
    const r = await svc.receive('wo1', 'u1');
    expect(r.entryNumber).toBe('PI-1');
    expect(created[0]).toMatchObject({ toWarehouseId: 'fg' });
    expect(created[0].lines[0]).toMatchObject({ itemCode: 'FG-1', quantity: 4, rate: 250 });

    const again = setup({ ...wo }, [], { entryNumber: 'PD-9' });
    expect(await again.svc.receive('wo1', 'u1')).toEqual({ skipped: 'already received in PD-9' });
  });
});

describe('work order lines from the BOM', () => {
  const { linesFromBom } = require('../../../src/modules/workflow/services/work-order-stock');
  it('scales top-level inputs to the planned quantity with scrap', () => {
    const lines = linesFromBom(
      2,
      [
        {
          id: 'b1',
          itemId: 'i1',
          itemCode: 'RM-1',
          itemName: 'Steel',
          itemType: 'Component',
          quantity: 4,
          scrapPercentage: 5,
          uom: 'KG',
          unitCost: 10,
        },
        {
          id: 'b2',
          itemId: 'i2',
          itemCode: 'SA-1',
          itemName: 'Frame',
          itemType: 'Sub-Assembly',
          quantity: 1,
          uom: 'PCS',
        },
        {
          id: 'b3',
          itemId: 'i3',
          itemCode: 'RM-3',
          itemName: 'Bolt',
          itemType: 'Component',
          quantity: 8,
          uom: 'PCS',
          parentItemId: 'i2',
          level: 2,
        },
        {
          id: 'b4',
          itemId: 'i4',
          itemCode: 'SC-1',
          itemName: 'Offcut',
          itemType: 'Scrap',
          quantity: 1,
          uom: 'KG',
        },
      ],
      10,
    );
    expect(lines.map((l: any) => [l.itemCode, l.requiredQuantity])).toEqual([
      ['RM-1', 21],
      ['SA-1', 5],
    ]);
    expect(lines[0]).toMatchObject({ bomItemId: 'b1', totalCost: 210 });
  });
});
