import { describeActivity, insertedRef } from '../../../src/modules/dashboard/activity-feed';

const base = { id: 'e1', occurredAt: new Date('2026-12-19T10:00:00Z'), entityId: 'abcdef12-3456' };

describe('dashboard activity feed', () => {
  it('describes a created document with its number and status', () => {
    const item = describeActivity({
      ...base,
      action: 'insert',
      entityName: 'PurchaseOrder',
      changes: { poNumber: 'PO-0007', status: 'Draft' },
    });
    expect(item).toMatchObject({
      module: 'procurement',
      title: 'Purchase order PO-0007',
      detail: 'Created (Draft)',
    });
  });

  it('shows a status change, using the number from the insert event', () => {
    const item = describeActivity(
      {
        ...base,
        action: 'update',
        entityName: 'WorkOrder',
        changes: { status: { from: 'In Progress', to: 'Completed' } },
      },
      'WO-12',
    );
    expect(item).toMatchObject({ title: 'Work order WO-12', detail: 'In Progress → Completed' });
  });

  it('skips updates that did not change status and entities outside the list', () => {
    expect(
      describeActivity({
        ...base,
        action: 'update',
        entityName: 'WorkOrder',
        changes: { notes: { from: 'a', to: 'b' } },
      }),
    ).toBeNull();
    expect(
      describeActivity({ ...base, action: 'insert', entityName: 'RolePermission', changes: {} }),
    ).toBeNull();
  });

  it('falls back to a short id when no number is known', () => {
    const item = describeActivity({
      ...base,
      action: 'remove',
      entityName: 'Invoice',
      changes: null,
    });
    expect(item).toMatchObject({ title: 'Invoice #abcdef12', detail: 'Deleted' });
  });

  it('reads the number only from insert events', () => {
    expect(
      insertedRef({
        ...base,
        action: 'insert',
        entityName: 'Shipment',
        changes: { shipmentNumber: 'SHP-00001' },
      }),
    ).toBe('SHP-00001');
    expect(
      insertedRef({
        ...base,
        action: 'update',
        entityName: 'Shipment',
        changes: { shipmentNumber: 'x' },
      }),
    ).toBeNull();
  });
});
