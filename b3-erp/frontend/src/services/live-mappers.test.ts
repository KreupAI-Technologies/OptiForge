import { mapApiWorkOrder } from './work-order.service';
import { mapApiSalesOrder } from './sales-order.service';
import { mapApiBOM } from './bom.service';
import { mapApiStockEntry, StockEntryType, StockEntryStatus } from './stock-entry.service';

describe('API response mappers (no mock data left)', () => {
  it('maps a work order from /production/work-order', () => {
    const wo = mapApiWorkOrder({
      id: 'w1', workOrderNumber: 'WO-1', status: 'Submitted', priority: 'Normal',
      itemId: 'i1', itemCode: 'IT-1', itemName: 'Sink', uom: 'Nos',
      plannedQuantity: '10', producedQuantity: '4', scrapQuantity: 0,
      plannedStartDate: '2026-12-01', plannedEndDate: '2026-12-05',
      workCenterId: 'wc1', workCenterCode: 'WC-1', createdAt: 'c', updatedAt: 'u',
    } as any);
    expect(wo).toMatchObject({
      productId: 'i1', productName: 'Sink', plannedQuantity: 10, completedQuantity: 4,
      status: 'Planned', priority: 'Medium', scheduledWorkCenterId: 'wc1',
    });
  });

  it('maps a sales order row, keeping the real paid amount', () => {
    const so = mapApiSalesOrder({
      id: 's1', orderNumber: 'SO-1', customerName: 'Acme', orderDate: 'd',
      requestedDeliveryDate: 'r', promisedDeliveryDate: null, status: 'Confirmed',
      paymentStatus: 'Partial', shippingAddress: { line1: '1 Road', city: 'Pune' },
      items: [], subtotal: 100, taxAmount: 18, discountAmount: 0, shippingAmount: 5,
      totalAmount: 123, paidAmount: 40, currency: 'INR', createdAt: 'c', updatedAt: 'u',
    } as any);
    expect(so).toMatchObject({
      paidAmount: 40, expectedDeliveryDate: 'r', shippingCost: 5, shippingAddress: '1 Road, Pune',
    });
  });

  it('maps a BOM and its lines', () => {
    const bom = mapApiBOM({
      id: 'b1', bomCode: 'BOM-1', bomName: 'Sink BOM', itemId: 'i1', itemCode: 'IT-1',
      itemName: 'Sink', bomType: 'Assembly', status: 'Active', version: '1.0',
      effectiveFrom: '2026-01-01', quantity: '1', uom: 'Nos', materialCost: '50',
      totalCost: '70', createdAt: 'c', updatedAt: 'u',
      items: [{ id: 'l1', itemId: 'r1', itemCode: 'RM-1', itemName: 'Sheet', quantity: '2', uom: 'Kg', unitCost: '10', totalCost: '20' }],
    } as any);
    expect(bom).toMatchObject({
      productCode: 'IT-1', bomType: 'Manufacturing', status: 'Active', baseQuantity: 1,
      totalMaterialCost: 50, totalCost: 70,
    });
    expect(bom.components[0]).toMatchObject({ itemCode: 'RM-1', quantity: 2, lineNumber: 1 });
  });

  it('maps a stock entry to the screen types', () => {
    const e = mapApiStockEntry({
      id: 'e1', entryNumber: 'SE-1', entryType: 'Purchase Receipt', movementDirection: 'In',
      status: 'Posted', postingDate: '2026-12-10', referenceType: 'Purchase Order',
      toWarehouseId: 'w1', totalValue: '500',
      lines: [{ id: 'l1', itemId: 'i1', itemCode: 'IT', itemName: 'X', quantity: '5', uom: 'Nos', rate: 100, amount: 500 }],
    });
    expect(e).toMatchObject({
      entryType: StockEntryType.RECEIPT, status: StockEntryStatus.POSTED, entryDate: '2026-12-10',
      referenceType: 'PURCHASE_ORDER', warehouseId: 'w1', totalItems: 1, totalQuantity: 5, totalValue: 500,
    });
  });
});

describe('Codex follow-ups on the live mappers', () => {
  it('turns a numeric BOM version into text', () => {
    const bom = mapApiBOM({ id: 'b', bomCode: 'B', bomName: 'B', itemId: 'i', itemCode: 'I', itemName: 'I',
      bomType: 'Manufacture', status: 'Active', version: 2, quantity: 1, items: [] } as any);
    expect(bom.version).toBe('2');
    expect(() => bom.version.replace('v', '')).not.toThrow();
  });

  it('names API order statuses the way the screens do', () => {
    const status = (s: string) => mapApiSalesOrder({ id: 's', status: s, items: [] } as any).status;
    expect(status('in_production')).toBe('In Production');
    expect(status('ready_for_dispatch')).toBe('In Production');
    expect(status('handover_pending')).toBe('Approved');
    expect(status('completed')).toBe('Delivered');
    expect(status('confirmed')).toBe('Confirmed');
  });

  it('keeps outbound purchase returns out of inbound returns', () => {
    const type = (t: string) => mapApiStockEntry({ id: 'e', entryType: t, status: 'Draft', lines: [] }).entryType;
    expect(type('Purchase Return')).toBe(StockEntryType.ISSUE);
    expect(type('Sales Return')).toBe(StockEntryType.RETURN);
  });
});
