import { PlannedOrderService } from '../../../src/modules/production/services/planned-order.service';

function setup(order: Record<string, any>, opts: { prFails?: boolean } = {}) {
  const row = { ...order };
  const repo = {
    findOne: jest.fn(async () => ({ ...row })),
    update: jest.fn(async (where: any, patch: any) => {
      const statuses: string[] | undefined =
        where.status?._value ?? (where.status ? [where.status] : undefined);
      if (statuses && !statuses.includes(row.status)) return { affected: 0 };
      Object.assign(row, patch);
      return { affected: 1 };
    }),
  };
  const prs = {
    create: jest.fn(async () => {
      if (opts.prFails) throw new Error('procurement down');
      return { id: 'pr-1', prNumber: 'PR-2026-0007' };
    }),
  };
  const wos = { create: jest.fn(async () => ({ id: 'wo-1', workOrderNumber: 'WO-2026-0003' })) };
  const service = new PlannedOrderService(repo as any, prs as any, wos as any);
  return { service, row, prs, wos };
}

const base = {
  id: 'po-1',
  orderNumber: 'PLO-0001',
  itemId: 'item-1',
  itemCode: 'RM-STEEL',
  itemName: 'Steel sheet',
  quantity: 40,
  uom: 'KG',
  dueDate: '2027-01-20',
  plannedStartDate: '2027-01-10',
  plannedEndDate: '2027-01-18',
  leadTimeDays: 5,
  priority: 5,
  estimatedCost: 4000,
  notes: null,
};

describe('planned order release', () => {
  it('raises a purchase requisition for a buy order and links it', async () => {
    const { service, row, prs } = setup({ ...base, orderType: 'purchase', status: 'firmed' });
    const res = await service.release('po-1');
    expect(res.document).toEqual({
      type: 'purchase_requisition',
      id: 'pr-1',
      number: 'PR-2026-0007',
    });
    expect(row).toMatchObject({ status: 'released', releasedOrderId: 'pr-1' });
    const pr = (prs.create.mock.calls[0] as any[])[0];
    expect(pr.requiredByDate).toBe('2027-01-20');
    expect(pr.items[0]).toMatchObject({
      itemCode: 'RM-STEEL',
      quantity: 40,
      uom: 'KG',
      estimatedUnitPrice: 100,
    });
  });

  it('raises a draft work order for a make order', async () => {
    const { service, row, wos } = setup({
      ...base,
      orderType: 'production',
      status: 'planned',
      bomId: 'bom-1',
    });
    const res = await service.release('po-1');
    expect(res.document).toEqual({ type: 'work_order', id: 'wo-1', number: 'WO-2026-0003' });
    expect((wos.create.mock.calls[0] as any[])[0]).toMatchObject({
      plannedQuantity: 40,
      bomId: 'bom-1',
      plannedStartDate: '2027-01-10',
      plannedEndDate: '2027-01-18',
    });
    expect(row.releasedOrderId).toBe('wo-1');
  });

  it('puts the order back when the document cannot be created', async () => {
    const { service, row } = setup(
      { ...base, orderType: 'purchase', status: 'firmed' },
      { prFails: true },
    );
    await expect(service.release('po-1')).rejects.toThrow('procurement down');
    expect(row.status).toBe('firmed');
    expect(row.releasedOrderId).toBeUndefined();
  });

  it('does not release twice', async () => {
    const { service, prs } = setup({ ...base, orderType: 'purchase', status: 'released' });
    await expect(service.release('po-1')).rejects.toThrow('only planned or firmed');
    expect(prs.create).not.toHaveBeenCalled();
  });

  it('refuses transfer orders', async () => {
    const { service } = setup({ ...base, orderType: 'transfer', status: 'planned' });
    await expect(service.release('po-1')).rejects.toThrow('stock transfers');
  });
});

describe('planned order create', () => {
  it('names the missing field when no item was picked', async () => {
    const { service } = setup({ ...base });
    await expect(service.create({ quantity: 5 })).rejects.toThrow(/item/i);
  });
});
