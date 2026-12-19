import { salesOrderOptions } from './project-form-options';

describe('salesOrderOptions', () => {
  it('lists live orders with their customer', () => {
    expect(
      salesOrderOptions([
        { orderNumber: 'SO-1', customerName: 'Taj', customerId: 'c1', status: 'Approved' },
        { orderNumber: 'SO-2', status: 'Cancelled' },
        { orderNumber: 'SO-3', status: 'Draft' },
      ]),
    ).toEqual([{ label: 'SO-1 · Taj', value: 'SO-1', customerName: 'Taj', customerId: 'c1' }]);
  });
});
