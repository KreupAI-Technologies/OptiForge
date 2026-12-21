import { vendorPayables } from '../../../src/modules/project-management/services/vendor-payables';

describe('vendorPayables', () => {
  const po = (id: string, total: number) => ({
    id,
    poNumber: `PO-${id}`,
    vendorId: 'v1',
    vendorName: 'Hettich',
    totalAmount: total,
  });
  const inv = (o: Record<string, unknown>) => ({
    id: String(o.id),
    purchaseOrderId: 'p1',
    internalInvoiceNumber: 'PI-1',
    vendorInvoiceNumber: 'H-9',
    status: 'Approved',
    totalAmount: 1000,
    tdsAmount: 0,
    paidAmount: 0,
    dueDate: '2026-12-31',
    ...o,
  });
  const today = new Date('2026-12-19T00:00:00Z');

  it('classifies each PO from its invoices', () => {
    const { rows, totals } = vendorPayables(
      [po('p1', 5000), po('p2', 2000), po('p3', 800), po('p4', 900), po('p5', 700)],
      [
        inv({ id: 'a', purchaseOrderId: 'p1', totalAmount: 3000, tdsAmount: 60, paidAmount: 1000 }),
        inv({
          id: 'b',
          purchaseOrderId: 'p2',
          totalAmount: 2000,
          paidAmount: 2000,
          status: 'Paid',
        }),
        inv({ id: 'c', purchaseOrderId: 'p3', status: 'Submitted', totalAmount: 800 }),
        inv({ id: 'd', purchaseOrderId: 'p4', totalAmount: 900, dueDate: '2026-12-01' }),
        inv({ id: 'x', purchaseOrderId: 'p5', status: 'Draft' }),
      ],
      today,
    );
    expect(rows.map((r) => r.status)).toEqual([
      'Partly paid',
      'Paid',
      'Awaiting approval',
      'Overdue',
      'Not invoiced',
    ]);
    expect(rows[0]).toMatchObject({
      invoiced: 2940,
      paid: 1000,
      balance: 1940,
      nextDue: '2026-12-31',
    });
    expect(totals).toEqual({
      committed: 9400,
      invoiced: 6640,
      paid: 3000,
      outstanding: 3640,
      overdue: 900,
    });
  });
});
