import { BadRequestException } from '@nestjs/common';
import { KittingService } from '../../../src/modules/inventory/services/kitting.service';

describe('KittingService.transitionOrder', () => {
  const order = (p: Record<string, unknown>) => ({
    id: 'o1',
    orderNumber: 'ASM-00001',
    orderType: 'assembly',
    kitNumber: 'KIT-00001',
    quantityOrdered: 10,
    quantityDone: 0,
    warehouse: 'WH-MAIN',
    status: 'pending',
    startDate: null,
    ...p,
  });
  const kit = (p: Record<string, unknown> = {}) => ({
    kitNumber: 'KIT-00001',
    kitName: 'Burner kit',
    outputItemId: 'item-kit',
    outputItemCode: 'KIT-BURNER',
    outputItemName: 'Burner kit',
    outputQuantity: 1,
    outputUOM: 'Set',
    components: [
      { itemCode: 'BOLT', quantity: 4 },
      { itemCode: 'PLATE', quantity: 1, uom: 'Nos' },
    ],
    ...p,
  });
  const make = (
    row: Record<string, unknown>,
    opts: { kit?: any; claim?: number; post?: jest.Mock } = {},
  ) => {
    const state = { ...row };
    const prisma = {
      kittingOrder: {
        findUnique: jest.fn().mockImplementation(async () => ({ ...state })),
        update: jest.fn().mockImplementation(async ({ data }) => Object.assign(state, data)),
        updateMany: jest.fn().mockImplementation(async ({ where, data }) => {
          if (opts.claim === 0 || state.status !== where.status) return { count: 0 };
          Object.assign(state, data);
          return { count: 1 };
        }),
      },
      inventoryKit: {
        updateMany: jest.fn(),
        findFirst: jest.fn().mockResolvedValue(opts.kit === undefined ? kit() : opts.kit),
      },
    };
    const stock = {
      postForSource: opts.post ?? jest.fn().mockResolvedValue({ id: 'se-1', lines: [] }),
    };
    const items = {
      find: jest.fn().mockResolvedValue([
        { id: 'item-bolt', itemCode: 'BOLT', itemName: 'Bolt', baseUOM: 'Nos' },
        { id: 'item-plate', itemCode: 'PLATE', itemName: 'Plate', baseUOM: 'Nos' },
      ]),
    };
    const warehouses = { findOne: jest.fn().mockResolvedValue({ id: 'wh-1' }) };
    return {
      prisma,
      stock,
      state,
      service: new KittingService(prisma as any, stock as any, items as any, warehouses as any),
    };
  };

  it('approves (starts) a pending order', async () => {
    const { service } = make(order({}));
    const r: any = await service.transitionOrder('o1', 'start');
    expect(r.status).toBe('in-progress');
    expect(r.startDate).toBeInstanceOf(Date);
  });

  it('completes an assembly: issues components, receives the kit item, counts the assembly', async () => {
    const { service, prisma, stock } = make(order({ status: 'in-progress' }));
    const r: any = await service.transitionOrder('o1', 'complete', 8);
    expect(r).toMatchObject({ status: 'completed', quantityDone: 8, stockEntryId: 'se-1' });
    const doc = stock.postForSource.mock.calls[0][0];
    expect(doc).toMatchObject({
      entryType: 'Repack',
      referenceType: 'Kitting Order',
      referenceId: 'o1',
    });
    expect(doc.lines).toEqual([
      expect.objectContaining({ itemId: 'item-bolt', quantity: 32, fromLocationId: 'wh-1' }),
      expect.objectContaining({ itemId: 'item-plate', quantity: 8, fromLocationId: 'wh-1' }),
      expect.objectContaining({ itemId: 'item-kit', quantity: 8, toLocationId: 'wh-1', rate: 0 }),
    ]);
    expect(prisma.inventoryKit.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { kitNumber: 'KIT-00001' } }),
    );
  });

  it('a disassembly issues the kit item and receives the components', async () => {
    const { service, stock } = make(order({ status: 'in-progress', orderType: 'disassembly' }));
    await service.transitionOrder('o1', 'complete', 2);
    const lines = stock.postForSource.mock.calls[0][0].lines;
    expect(lines[0]).toMatchObject({ itemId: 'item-kit', quantity: 2, fromLocationId: 'wh-1' });
    expect(lines.slice(1).map((l: any) => l.toLocationId)).toEqual(['wh-1', 'wh-1']);
  });

  it('completing twice moves stock once', async () => {
    const { service, stock } = make(order({ status: 'in-progress' }));
    await service.transitionOrder('o1', 'complete');
    await expect(service.transitionOrder('o1', 'complete')).rejects.toThrow(/cannot be completed/);
    expect(stock.postForSource).toHaveBeenCalledTimes(1);
  });

  it('a lost race to complete does not move stock', async () => {
    const { service, stock } = make(order({ status: 'in-progress' }), { claim: 0 });
    await expect(service.transitionOrder('o1', 'complete')).rejects.toThrow(BadRequestException);
    expect(stock.postForSource).not.toHaveBeenCalled();
  });

  it('puts the order back in progress when the stock post fails', async () => {
    const post = jest.fn().mockRejectedValue(new BadRequestException('Insufficient stock'));
    const { service, state, prisma } = make(order({ status: 'in-progress' }), { post });
    await expect(service.transitionOrder('o1', 'complete')).rejects.toThrow(/Insufficient/);
    expect(prisma.kittingOrder.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'in-progress' }) }),
    );
    expect(state.status).toBe('in-progress');
  });

  it('refuses to complete a kit without an output item', async () => {
    const { service, stock } = make(order({ status: 'in-progress' }), {
      kit: kit({ outputItemId: null }),
    });
    await expect(service.transitionOrder('o1', 'complete')).rejects.toThrow(/no output item/);
    expect(stock.postForSource).not.toHaveBeenCalled();
  });

  it('refuses a transition the status does not allow, or too much done', async () => {
    await expect(make(order({})).service.transitionOrder('o1', 'complete')).rejects.toThrow(
      BadRequestException,
    );
    await expect(
      make(order({ status: 'in-progress' })).service.transitionOrder('o1', 'complete', 11),
    ).rejects.toThrow(/between 0 and 10/);
    await expect(
      make(order({ status: 'completed' })).service.transitionOrder('o1', 'cancel'),
    ).rejects.toThrow(/cannot be cancelled/);
  });
});
