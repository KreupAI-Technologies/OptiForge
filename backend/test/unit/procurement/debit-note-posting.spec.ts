import { PurchaseInvoiceService } from '../../../src/modules/procurement/services/purchase-invoice.service';
import {
  InvoiceType,
  PurchaseInvoice,
  PurchaseInvoiceStatus,
} from '../../../src/modules/procurement/entities/purchase-invoice.entity';
import { supplierInvoicePostingLines } from '../../../src/modules/procurement/services/supplier-invoice-posting';
import { PostingKey } from '../../../src/modules/finance/posting/posting-keys';

/** GAP-23: a debit note for a purchase return posts and reduces the payable. */
describe('PurchaseInvoiceService: purchase return debit note', () => {
  const note = (p: Partial<PurchaseInvoice> = {}) =>
    ({
      id: 'dn-1',
      internalInvoiceNumber: 'DN-202612-00001',
      vendorInvoiceNumber: 'PRN-1',
      invoiceDate: '2026-12-17',
      invoiceType: InvoiceType.DEBIT_NOTE,
      status: PurchaseInvoiceStatus.APPROVED,
      isApproved: true,
      isPostedToAccounting: false,
      purchaseReturnId: 'ret-1',
      againstInvoiceId: 'inv-1',
      vendorId: 'V1',
      vendorName: 'Alpha Steels',
      subtotal: 500,
      taxableAmount: 500,
      totalTaxAmount: 90,
      totalAmount: 590,
      exchangeRate: 1,
      goodsReceipts: [],
      ...p,
    }) as unknown as PurchaseInvoice;

  const setup = (n: PurchaseInvoice, target: Partial<PurchaseInvoice> | null) => {
    const updates: Array<{ id: string; data: any }> = [];
    const manager = {
      findOne: jest.fn(async (_e: any, q: any) => {
        if (q.where.id === n.id) return n;
        if (target && q.where.id === target.id) return target;
        return null;
      }),
      find: jest.fn(async () => []),
      update: jest.fn(async (_e: any, where: any, data: any) =>
        updates.push({ id: where.id, data }),
      ),
    };
    const ledger = { post: jest.fn(async () => ({ id: 'je-1', journalNumber: 'JE-1' })) };
    const repo = { findOne: jest.fn(async () => n) };
    const service = new PurchaseInvoiceService(
      repo as any,
      { transaction: (fn: any) => fn(manager) } as any,
      ledger as any,
    );
    return { service, updates, ledger, manager };
  };

  it('posts Dr Accounts Payable / Cr Purchase Returns, Cr GST input', async () => {
    const { manager } = setup(note(), null);
    const lines = await supplierInvoicePostingLines(manager as any, note());
    const by = (k: PostingKey) => lines.find((l) => l.key === k)!;
    expect(by(PostingKey.ACCOUNTS_PAYABLE)).toMatchObject({ debit: 590 });
    expect(by(PostingKey.PURCHASE_RETURNS)).toMatchObject({ credit: 500 });
    expect(by(PostingKey.GST_INPUT)).toMatchObject({ credit: 90 });
    expect(lines.some((l) => l.key === PostingKey.GRNI)).toBe(false);
  });

  it('applies the note to the invoice it is against, up to its balance', async () => {
    const target = {
      id: 'inv-1',
      vendorId: 'V1',
      invoiceType: InvoiceType.STANDARD,
      status: PurchaseInvoiceStatus.POSTED,
      isPostedToAccounting: true,
      balanceAmount: 1000,
      debitNoteAmount: 0,
    };
    const { service, updates } = setup(note(), target);
    await service.postToAccounting('dn-1');
    expect(updates.find((u) => u.id === 'inv-1')!.data).toEqual({
      debitNoteAmount: 590,
      balanceAmount: 410,
    });
    expect(updates.find((u) => u.id === 'dn-1')!.data).toMatchObject({
      status: PurchaseInvoiceStatus.POSTED,
      balanceAmount: 0,
    });
  });

  it('settles a smaller invoice and keeps the rest as a credit with the supplier', async () => {
    const target = {
      id: 'inv-1',
      vendorId: 'V1',
      invoiceType: InvoiceType.STANDARD,
      status: PurchaseInvoiceStatus.PARTIALLY_PAID,
      isPostedToAccounting: true,
      balanceAmount: 400,
      debitNoteAmount: 0,
    };
    const { service, updates } = setup(note(), target);
    await service.postToAccounting('dn-1');
    expect(updates.find((u) => u.id === 'inv-1')!.data).toEqual({
      debitNoteAmount: 400,
      balanceAmount: 0,
      status: PurchaseInvoiceStatus.PAID,
    });
    expect(updates.find((u) => u.id === 'dn-1')!.data.balanceAmount).toBe(-190);
  });

  it('does not touch an invoice of another vendor', async () => {
    const target = {
      id: 'inv-1',
      vendorId: 'V2',
      invoiceType: InvoiceType.STANDARD,
      status: PurchaseInvoiceStatus.POSTED,
      isPostedToAccounting: true,
      balanceAmount: 1000,
    };
    const { service, updates } = setup(note(), target);
    await service.postToAccounting('dn-1');
    expect(updates.find((u) => u.id === 'inv-1')).toBeUndefined();
    expect(updates.find((u) => u.id === 'dn-1')!.data.balanceAmount).toBe(-590);
  });

  it('a debit note posts once', async () => {
    const { service } = setup(note({ isPostedToAccounting: true }), null);
    await expect(service.postToAccounting('dn-1')).rejects.toThrow(/already posted/);
  });
});
