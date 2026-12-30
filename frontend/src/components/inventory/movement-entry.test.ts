import { movementEntry, MovementInput } from './movement-entry';

const base: MovementInput = {
  movementType: 'receipt', movementDate: '2026-12-19', itemId: 'i1', itemCode: 'SS304', itemName: 'Sheet', currentStock: 10,
  quantity: 5, uom: 'Nos', unitCost: 100, warehouseId: 'w1', referenceType: 'Purchase Order', referenceNumber: 'PO-1',
  reason: 'Delivery', remarks: '', batchNumber: '', serialNumbers: [],
};

describe('movementEntry', () => {
  it('receipt goes into the warehouse at cost', () => {
    const r = movementEntry(base);
    expect(r).toEqual({ ok: true, body: expect.objectContaining({ entryType: 'Material Receipt', toWarehouseId: 'w1', referenceType: 'Purchase Order' }) });
    if (r.ok) expect((r.body.lines as any[])[0]).toMatchObject({ quantity: 5, rate: 100, lineNumber: 1 });
  });

  it('issue leaves the warehouse without a rate', () => {
    const r = movementEntry({ ...base, movementType: 'issue' });
    if (!r.ok) throw new Error(r.error);
    expect(r.body).toMatchObject({ entryType: 'Material Issue', fromWarehouseId: 'w1' });
    expect((r.body.lines as any[])[0].rate).toBeUndefined();
  });

  it('adjustment moves the difference to the counted balance', () => {
    const down = movementEntry({ ...base, movementType: 'adjustment', quantity: 7, referenceType: 'Physical Count' });
    if (!down.ok) throw new Error(down.error);
    expect(down.body).toMatchObject({ entryType: 'Material Issue', referenceType: 'Stock Adjustment: Physical Count' });
    expect((down.body.lines as any[])[0].quantity).toBe(3);
    expect(movementEntry({ ...base, movementType: 'adjustment', quantity: 10 })).toMatchObject({ ok: false });
  });

  it('one line per serial number', () => {
    const r = movementEntry({ ...base, quantity: 2, serialNumbers: ['A', 'B'] });
    if (!r.ok) throw new Error(r.error);
    expect(r.body.lines).toHaveLength(2);
    expect(movementEntry({ ...base, quantity: 3, serialNumbers: ['A'] })).toMatchObject({ ok: false });
  });

  it('keeps the batch number and the shelf', () => {
    const r = movementEntry({ ...base, batchNumber: ' B1 ', toLocation: 'A-01', fromLocation: '' });
    if (!r.ok) throw new Error(r.error);
    expect((r.body.lines as any[])[0]).toMatchObject({ batchNumber: 'B1', toLocationName: 'A-01', fromLocationName: undefined });
  });
});
