import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  InvoiceOverdueService,
  daysOverdue,
  overduePayload,
} from '../../../src/modules/finance/services/invoice-overdue.service';
import {
  Invoice,
  InvoiceStatus,
  InvoiceType,
} from '../../../src/modules/finance/entities/invoice.entity';

const inv = (over: Partial<Invoice> = {}): Invoice =>
  ({
    id: 'i1',
    invoiceNumber: 'INV-1',
    invoiceType: InvoiceType.SALES_INVOICE,
    partyId: 'c1',
    partyName: 'Acme',
    referenceId: 'o1',
    totalAmount: 5000,
    paidAmount: 1000,
    balanceAmount: 4000,
    dueDate: '2026-12-10',
    status: InvoiceStatus.SENT,
    companyId: 'co1',
    ...over,
  }) as unknown as Invoice;

describe('invoice overdue sweep', () => {
  it('counts calendar days past due', () => {
    expect(daysOverdue('2026-12-10', '2026-12-20')).toBe(10);
    expect(daysOverdue('2026-12-20', '2026-12-20')).toBe(0);
    expect(daysOverdue(new Date('2026-12-19T23:00:00Z'), new Date('2026-12-20T01:00:00Z'))).toBe(1);
  });

  it('describes the customer or vendor side of the invoice', () => {
    const s = overduePayload(inv(), '2026-12-20');
    expect(s).toMatchObject({
      customerId: 'c1',
      orderId: 'o1',
      balanceAmount: 4000,
      daysOverdue: 10,
      type: 'sales',
    });
    const p = overduePayload(inv({ invoiceType: InvoiceType.PURCHASE_INVOICE }), '2026-12-20');
    expect(p).toMatchObject({ vendorId: 'c1', type: 'purchase' });
    expect(p.customerId).toBeUndefined();
    expect(p.orderId).toBeUndefined();
  });

  function setup(rows: Invoice[], affected: number[]) {
    const qb: any = {};
    for (const m of ['where', 'andWhere', 'orderBy', 'take']) qb[m] = jest.fn(() => qb);
    qb.getMany = jest.fn(async () => rows);
    const repo: any = {
      createQueryBuilder: jest.fn(() => qb),
      update: jest.fn(async () => ({ affected: affected.shift() ?? 0 })),
    };
    const events = { emit: jest.fn() } as unknown as EventEmitter2;
    return { svc: new InvoiceOverdueService(repo, events), repo, events };
  }

  it('moves each due invoice once and announces only the ones it moved', async () => {
    const { svc, repo, events } = setup([inv(), inv({ id: 'i2', invoiceNumber: 'INV-2' })], [1, 0]);
    const moved = await svc.markOverdue(new Date('2026-12-20T05:00:00Z'));
    expect(moved).toBe(1);
    expect(repo.update).toHaveBeenCalledTimes(2);
    expect(repo.update.mock.calls[0][1]).toEqual({ status: InvoiceStatus.OVERDUE });
    const emitted = (events.emit as jest.Mock).mock.calls;
    expect(emitted.map((c) => c[0])).toEqual(['payment.overdue', 'workflow.event']);
    expect(emitted[1][1]).toMatchObject({ type: 'payment.overdue', companyId: 'co1' });
    expect(emitted[0][1]).toMatchObject({ invoiceNumber: 'INV-1', daysOverdue: 10 });
  });
});
