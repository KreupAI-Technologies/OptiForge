import { PurchaseReturnService } from '../../../src/modules/procurement/services/purchase-return.service';
import {
  PurchaseReturn,
  PurchaseReturnStatus,
} from '../../../src/modules/procurement/entities/purchase-return.entity';
import { GoodsReceipt } from '../../../src/modules/procurement/entities/goods-receipt.entity';
import { GoodsReceiptItem } from '../../../src/modules/procurement/entities/goods-receipt-item.entity';
import {
  InvoiceType,
  PurchaseInvoice,
  PurchaseInvoiceStatus,
} from '../../../src/modules/procurement/entities/purchase-invoice.entity';
import { StockMovementOutboxEntry } from '../../../src/modules/inventory/outbox/stock-movement-outbox.entity';

jest.mock('../../../src/common/numbering', () => ({
  nextDocumentNumber: jest.fn().mockResolvedValue('DN-202612-00001'),
}));

/**
 * GAP-23: dispatching a purchase return moves the returned stock out
 * (stock_movement_outbox) and raises one draft supplier debit note.
 */
describe('PurchaseReturnService.dispatch', () => {
  const baseReturn = (p: Partial<PurchaseReturn> = {}): PurchaseReturn =>
    ({
      id: 'ret-1',
      companyId: 'co-1',
      returnNumber: 'PRN-202612-00001',
      status: PurchaseReturnStatus.APPROVED,
      vendorId: 'V1',
      vendorName: 'Alpha Steels',
      vendorCode: 'V-001',
      goodsReceiptId: 'grn-1',
      goodsReceiptNumber: 'GRN-1',
      purchaseOrderId: 'po-1',
      currency: 'INR',
      subtotal: 500,
      taxAmount: 90,
      totalAmount: 590,
      items: [
        {
          lineNumber: 1,
          grnItemId: 'gi-1',
          itemId: 'SS-304',
          itemCode: 'SS-304',
          itemName: 'SS 304 sheet',
          description: '',
          uom: 'Sheets',
          receivedQuantity: 10,
          returnQuantity: 5,
          unitPrice: 100,
          lineTotal: 500,
          taxAmount: 90,
          totalAmount: 590,
          returnReason: 'Damaged',
          remarks: '',
        },
      ],
      ...p,
    }) as PurchaseReturn;

  const setup = (opts: {
    ret?: PurchaseReturn;
    grnItem?: Partial<GoodsReceiptItem>;
    invoices?: Partial<PurchaseInvoice>[];
    existingNote?: Partial<PurchaseInvoice> | null;
  }) => {
    const ret = opts.ret ?? baseReturn();
    const saved: any[] = [];
    const manager = {
      findOne: jest.fn(async (entity: any, q: any) => {
        if (entity === PurchaseReturn) return ret;
        if (entity === PurchaseInvoice) return opts.existingNote ?? null;
        return null;
      }),
      find: jest.fn(async (entity: any) => {
        if (entity === GoodsReceiptItem) {
          return [
            {
              id: 'gi-1',
              goodsReceiptId: 'grn-1',
              warehouseId: null,
              rejectedQuantity: 0,
              purchaseReturnId: null,
              ...opts.grnItem,
            },
          ];
        }
        if (entity === GoodsReceipt) return [{ id: 'grn-1', warehouseId: 'WH-1' }];
        if (entity === PurchaseInvoice) return opts.invoices ?? [];
        return [];
      }),
      create: jest.fn((entity: any, data: any) => ({ __entity: entity, ...data })),
      save: jest.fn(async (row: any) => {
        saved.push(row);
        return row.__entity === PurchaseInvoice ? { id: 'dn-1', ...row } : row;
      }),
    };
    const dataSource = { transaction: jest.fn((fn: any) => fn(manager)) };
    const events = { emit: jest.fn() };
    const service = new PurchaseReturnService({} as any, dataSource as any, events as any);
    return { service, saved, events, ret };
  };

  it('queues the returned stock out of the receipt warehouse and raises a draft debit note', async () => {
    const invoice = {
      id: 'inv-1',
      internalInvoiceNumber: 'PINV-1',
      invoiceType: InvoiceType.STANDARD,
      status: PurchaseInvoiceStatus.POSTED,
      goodsReceipts: [{ grnId: 'grn-1' }] as any,
      exchangeRate: 1,
    };
    const { service, saved, events } = setup({ invoices: [invoice] });
    const r = await service.dispatch('ret-1', { transporterName: 'FastMove' } as any);

    const outbox = saved.find((s) => s.__entity === StockMovementOutboxEntry);
    expect(outbox).toMatchObject({ sourceType: 'Purchase Return', sourceId: 'ret-1' });
    expect(outbox.document).toMatchObject({ entryType: 'Purchase Return', referenceId: 'ret-1' });
    expect(outbox.document.lines).toEqual([
      expect.objectContaining({ itemId: 'SS-304', quantity: 5, fromLocationId: 'WH-1' }),
    ]);
    expect(events.emit).toHaveBeenCalled();

    const note = saved.find((s) => s.__entity === PurchaseInvoice);
    expect(note).toMatchObject({
      invoiceType: InvoiceType.DEBIT_NOTE,
      status: PurchaseInvoiceStatus.DRAFT,
      purchaseReturnId: 'ret-1',
      againstInvoiceId: 'inv-1',
      vendorId: 'V1',
      subtotal: 500,
      totalTaxAmount: 90,
      totalAmount: 590,
    });
    expect(r).toMatchObject({
      status: PurchaseReturnStatus.DISPATCHED,
      debitNoteId: 'dn-1',
      debitNoteNumber: 'DN-202612-00001',
      isInventoryAdjusted: true,
    });
  });

  it('goods rejected at inspection never went into stock, so only the debit note is raised', async () => {
    const { service, saved, events } = setup({
      grnItem: { rejectedQuantity: 5, purchaseReturnId: 'ret-1' },
    });
    const r = await service.dispatch('ret-1', {} as any);
    expect(saved.some((s) => s.__entity === StockMovementOutboxEntry)).toBe(false);
    expect(events.emit).not.toHaveBeenCalled();
    expect(saved.find((s) => s.__entity === PurchaseInvoice)).toMatchObject({
      againstInvoiceId: null,
    });
    expect(r.debitNoteNumber).toBe('DN-202612-00001');
  });

  it('a return that is not approved (e.g. already dispatched) moves nothing', async () => {
    const { service, saved } = setup({
      ret: baseReturn({ status: PurchaseReturnStatus.DISPATCHED }),
    });
    await expect(service.dispatch('ret-1', {} as any)).rejects.toThrow(/cannot be dispatched/);
    expect(saved).toHaveLength(0);
  });

  it('reuses a debit note already raised for the return', async () => {
    const { service, saved } = setup({
      existingNote: { id: 'dn-0', internalInvoiceNumber: 'DN-202612-00000' },
    });
    const r = await service.dispatch('ret-1', {} as any);
    expect(saved.filter((s) => s.__entity === PurchaseInvoice)).toHaveLength(0);
    expect(r.debitNoteId).toBe('dn-0');
  });
});
