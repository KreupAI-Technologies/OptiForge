import apiClient from '@/lib/api-client';
import { InvoiceService } from './invoice.service';

jest.mock('@/lib/api-client', () => ({ __esModule: true, default: { get: jest.fn() } }));

it('offers CRM and core customers, and keeps two records with one name apart', async () => {
  (apiClient.get as jest.Mock).mockImplementation((url: string) =>
    Promise.resolve({
      data:
        url === '/crm/customers'
          ? [{ id: 'a', customerName: 'Blue Fig' }]
          : [{ id: 'b', customerName: 'Blue Fig' }, { id: 'a', customerName: 'Blue Fig' }],
    })
  );
  expect((await InvoiceService.getParties('Customer')).map((p) => p.id)).toEqual(['a', 'b']);
});
