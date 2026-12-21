jest.mock('@/lib/api-client', () => ({ __esModule: true, default: { get: jest.fn() } }));
import { itemScan, workOrderScan } from './scan-lookup';

describe('scan lookup mapping', () => {
  it('maps a work order to WIP status', () => {
    const r = workOrderScan({ id: 'w1', workOrderNumber: 'WO-1', status: 'In Progress', itemCode: 'P1', itemName: 'Panel', plannedQuantity: '10', producedQuantity: '4', workCenterCode: 'WC-A' }, 'WO-1');
    expect(r.result).toBe('success');
    expect(r.wipStatus).toMatchObject({ workOrderId: 'w1', status: 'in-progress', quantity: 10, completedQty: 4, currentOperation: 'WC-A' });
  });

  it('warns on cancelled work orders', () => {
    expect(workOrderScan({ id: 'w', workOrderNumber: 'WO-2', status: 'Cancelled' }, 'WO-2').result).toBe('warning');
  });

  it('matches items by code, barcode or SKU only', () => {
    const rows = [{ id: 'i1', itemCode: 'BOLT-1', barcode: '890123', itemName: 'Bolt' }];
    expect(itemScan(rows, '890123')?.item?.id).toBe('i1');
    expect(itemScan(rows, 'bolt-1')?.item?.name).toBe('Bolt');
    expect(itemScan(rows, 'Bolt')).toBeNull();
  });
});
