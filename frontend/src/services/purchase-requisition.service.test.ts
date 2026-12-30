import apiClient from '@/lib/api-client';
import { fromBackend, purchaseRequisitionService } from './purchase-requisition.service';

jest.mock('@/lib/api-client', () => ({ __esModule: true, default: { post: jest.fn() } }));

describe('purchase requisition form', () => {
  it('sends the delivery details and what was asked on each line, and reads them back', async () => {
    const post = apiClient.post as jest.Mock;
    post.mockImplementation((_url: string, body: any) => Promise.resolve({ data: { id: 'r1', status: 'Draft', totalAmount: 0, ...body } }));
    const saved = await purchaseRequisitionService.createRequisition({
      title: 'Sheets', department: 'Production', priority: 'High', requiredDate: '2026-12-31', currency: 'INR', requesterName: 'Asha',
      details: { deliveryLocation: 'Main Warehouse', contactPhone: '98765' },
      items: [{ itemId: 'i1', itemCode: 'SS', quantity: 2, estimatedUnitPrice: 10, requiredDate: '2026-12-31', specification: '2 mm', category: 'Raw Materials', urgency: 'urgent', suggestedVendorName: 'Prime Steel' }],
    });
    expect(post.mock.calls[0][1]).toMatchObject({
      requesterName: 'Asha',
      customFields: { deliveryLocation: 'Main Warehouse', contactPhone: '98765' },
      items: [{ specification: '2 mm', category: 'Raw Materials', urgency: 'urgent', preferredVendor: 'Prime Steel', estimatedTotal: 20 }],
    });
    expect(saved.details.deliveryLocation).toBe('Main Warehouse');
    expect(saved.items[0]).toMatchObject({ specification: '2 mm', suggestedVendorName: 'Prime Steel', category: 'Raw Materials' });
  });

  it('reads a requisition saved before the details were kept', () => {
    expect(fromBackend({ id: 'r', status: 'Draft', customFields: null } as any).details).toEqual({});
  });
});
