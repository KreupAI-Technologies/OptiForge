import { InvoiceStatus } from '@/services/invoice.service';
import { toPortalInvoices, toPortalReceipts, toPortalStatement } from './portal-finance';

const inv = (over: Record<string, unknown>) =>
  ({
    id: 'i',
    invoiceNumber: 'INV-1',
    status: InvoiceStatus.SENT,
    invoiceDate: new Date('2026-11-01'),
    dueDate: new Date('2026-12-01'),
    totalAmount: 100,
    amountDue: 100,
    ...over,
  }) as any;

describe('portal finance mappers', () => {
  it('lists issued invoices only and grades them paid, overdue or pending', () => {
    const rows = toPortalInvoices(
      [
        inv({ id: 'draft', status: InvoiceStatus.DRAFT }),
        inv({ id: 'void', status: InvoiceStatus.VOID }),
        inv({ id: 'paid', status: InvoiceStatus.PAID, amountDue: 0 }),
        inv({ id: 'late' }),
        inv({ id: 'open', dueDate: new Date('2027-01-15') }),
      ],
      '2026-12-18',
    );
    expect(Object.fromEntries(rows.map((r) => [r.id, r.status]))).toEqual({ paid: 'paid', late: 'overdue', open: 'pending' });
  });

  it('keeps posted receipts net of refunds, with the invoices they settle', () => {
    const rows = toPortalReceipts([
      { id: 'a', paymentType: 'Receipt', status: 'Processed', isPosted: true, paymentNumber: 'RCP-1', amount: '50', paymentDate: '2026-12-02', paymentMethod: 'NEFT', transactionReference: 'UTR9', invoiceAllocations: [{ invoiceNumber: 'INV-1' }] },
      { id: 'b', paymentType: 'Receipt', status: 'Draft', amount: 10 },
      { id: 'c', paymentType: 'Payment', status: 'Processed', isPosted: true, amount: 10 },
      { id: 'd', paymentType: 'Receipt', status: 'Approved', isPosted: false, amount: 30 },
      { id: 'e', paymentType: 'Receipt', status: 'Refunded', isPosted: true, amount: 40, refundAmount: 40 },
      { id: 'f', paymentType: 'Receipt', status: 'Refunded', isPosted: true, amount: 40, refundAmount: 15, paymentDate: '2026-12-01' },
    ]);
    expect(rows.map((r) => [r.id, r.amount])).toEqual([
      ['a', 50],
      ['f', 25],
    ]);
    expect(rows[0]).toMatchObject({ receiptNumber: 'RCP-1', invoiceNumber: 'INV-1', paymentMethod: 'NEFT', transactionId: 'UTR9' });
  });

  it('types statement lines from their ledger reference type', () => {
    const lines = toPortalStatement({
      partyId: 'c', partyName: 'C', side: 'Customer', from: '2026-12-01', to: '2026-12-31', openingBalance: 0, closingBalance: 70,
      lines: [
        { date: '2026-12-01', reference: 'INV-1', type: 'Sales Invoice', description: '', debit: 100, credit: 0, balance: 100 },
        { date: '2026-12-02', reference: 'RCP-1', type: 'Payment', description: '', debit: 0, credit: 20, balance: 80 },
        { date: '2026-12-03', reference: 'CN-1', type: 'Credit Note', description: '', debit: 0, credit: 10, balance: 70 },
      ],
    });
    expect(lines.map((l) => l.type)).toEqual(['invoice', 'payment', 'credit']);
  });
});
