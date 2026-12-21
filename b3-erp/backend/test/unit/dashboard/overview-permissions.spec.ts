import { DashboardService } from '../../../src/modules/dashboard/dashboard.service';

const repo = {
  count: jest.fn(async () => 3),
  find: jest.fn(async () => [
    {
      id: 'a1',
      occurredAt: new Date(),
      entityId: 'i1',
      action: 'insert',
      entityName: 'Invoice',
      changes: { invoiceNumber: 'INV-1', status: 'Draft' },
    },
    {
      id: 'a2',
      occurredAt: new Date(),
      entityId: 'p1',
      action: 'insert',
      entityName: 'PurchaseOrder',
      changes: { poNumber: 'PO-1', status: 'Draft' },
    },
  ]),
};
const prisma = {
  salesOrder: { count: jest.fn(async () => 5) },
  supportTicket: { count: jest.fn(async () => 2) },
};
const service = () => new DashboardService(prisma as any, { getRepository: () => repo } as any);

describe('dashboard overview is limited to modules the caller may view', () => {
  it('a procurement user sees procurement only', async () => {
    const res = await service().getOverview(new Date(), ['PROCUREMENT_VIEW']);
    expect(Object.keys(res.modules)).toEqual(expect.arrayContaining(['procurement', 'workflow']));
    expect(res.modules.finance).toBeUndefined();
    expect(res.modules.hr).toBeUndefined();
    expect(res.metrics.totalInvoices).toBeNull();
    expect(res.metrics.employees).toBeNull();
    expect(res.productionPanel).toBeNull();
    expect(res.tiles).toEqual([]);
    expect(res.activity.map((a) => a.title)).toEqual(['Purchase order PO-1']);
  });

  it('an administrator with * sees everything', async () => {
    const res = await service().getOverview(new Date(), ['*']);
    expect(res.modules.finance).toBeDefined();
    expect(res.metrics.totalOrders).toBe(5);
    expect(res.tiles).toHaveLength(4);
    expect(res.activity).toHaveLength(2);
  });
});
