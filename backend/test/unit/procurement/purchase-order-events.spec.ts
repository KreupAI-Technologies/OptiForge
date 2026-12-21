import { EventEmitter2 } from '@nestjs/event-emitter';
import { PurchaseOrderService } from '../../../src/modules/procurement/services/purchase-order.service';
import { POStatus } from '../../../src/modules/procurement/entities/purchase-order.entity';

describe('purchase order events', () => {
  function setup(status = POStatus.APPROVED) {
    const po: any = {
      id: 'po1',
      poNumber: 'PO-1',
      vendorId: 'v1',
      vendorName: 'Steel Co',
      vendorEmail: 'sales@steel.test',
      totalAmount: '1180.00',
      currency: 'INR',
      deliveryDate: new Date('2027-01-05'),
      status,
      companyId: 'co1',
      customFields: {},
    };
    const poRepo: any = {
      findOne: jest.fn(async () => po),
      save: jest.fn(async (x: any) => x),
    };
    const itemRepo: any = {
      find: jest.fn(async () => [
        {
          itemId: 'i1',
          itemCode: 'ST-1',
          itemName: 'Sheet',
          orderedQuantity: '10',
          uom: 'NOS',
          unitPrice: '100',
          lineNumber: 1,
        },
      ]),
    };
    const emit = jest.fn();
    const svc = new PurchaseOrderService(poRepo, itemRepo, { emit } as unknown as EventEmitter2);
    return { svc, emit, po };
  }

  it('sending an approved PO raises purchase_order.sent with its lines', async () => {
    const { svc, emit } = setup();
    await svc.send('po1');
    expect(emit.mock.calls.map((c) => c[0])).toEqual(['purchase_order.sent', 'workflow.event']);
    expect(emit.mock.calls[0][1]).toMatchObject({
      poNumber: 'PO-1',
      vendorName: 'Steel Co',
      totalAmount: 1180,
      status: POStatus.IN_PROGRESS,
      items: [{ itemCode: 'ST-1', quantity: 10, unitPrice: 100, unit: 'NOS' }],
    });
    expect(emit.mock.calls[1][1]).toMatchObject({ companyId: 'co1' });
  });

  it('a refused send raises nothing', async () => {
    const { svc, emit } = setup(POStatus.DRAFT);
    await expect(svc.send('po1')).rejects.toThrow();
    expect(emit).not.toHaveBeenCalled();
  });
});
