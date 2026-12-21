import { PurchaseReturnService } from '../../../src/modules/procurement/services/purchase-return.service';
import {
  PurchaseReturn,
  PurchaseReturnStatus,
} from '../../../src/modules/procurement/entities/purchase-return.entity';
import { GoodsReceipt } from '../../../src/modules/procurement/entities/goods-receipt.entity';
import { GoodsReceiptItem } from '../../../src/modules/procurement/entities/goods-receipt-item.entity';
import { PurchaseInvoice } from '../../../src/modules/procurement/entities/purchase-invoice.entity';
import { PurchaseReturnQueryDto } from '../../../src/modules/procurement/dto';

/**
 * GAP-23 purchase return screen: the list filters and pages, the screen can
 * find receipts with rejected goods to return, and a return shows its debit
 * note and the invoice that note applies to.
 */
describe('PurchaseReturnService views', () => {
  const qbMock = (rows: unknown[], total = rows.length) => {
    const calls: Array<[string, unknown]> = [];
    const qb: any = {
      andWhere: jest.fn((sql: string, p: unknown) => (calls.push([sql, p]), qb)),
      where: jest.fn((sql: string, p: unknown) => (calls.push([sql, p]), qb)),
      orderBy: jest.fn(() => qb),
      addOrderBy: jest.fn(() => qb),
      skip: jest.fn(() => qb),
      take: jest.fn(() => qb),
      getManyAndCount: jest.fn(async () => [rows, total]),
      getMany: jest.fn(async () => rows),
    };
    return { qb, calls };
  };

  it('filters by status, vendor and text and returns the paged envelope', async () => {
    const { qb, calls } = qbMock(
      [
        {
          id: 'r1',
          returnNumber: 'PRN-1',
          status: PurchaseReturnStatus.APPROVED,
          totalAmount: '590.00',
          subtotal: '500',
          taxAmount: '90',
        },
      ],
      61,
    );
    const repo = { createQueryBuilder: jest.fn(() => qb) };
    const service = new PurchaseReturnService(repo as any, {} as any);
    const query = Object.assign(new PurchaseReturnQueryDto(), {
      status: PurchaseReturnStatus.APPROVED,
      vendorId: 'V1',
      search: '50%_off',
      page: 3,
      limit: 20,
    });
    const res = await service.findAll(query);

    expect(calls.map((c) => c[0])).toEqual([
      'r.status = :status',
      'r.vendorId = :vendorId',
      expect.stringContaining('r.returnNumber ILIKE :q'),
    ]);
    // LIKE wildcards typed by the user are matched literally.
    expect(calls[2][1]).toEqual({ q: '%50\\%\\_off%' });
    expect(qb.skip).toHaveBeenCalledWith(40);
    expect(qb.take).toHaveBeenCalledWith(20);
    expect(res.pagination).toMatchObject({ total: 61, page: 3, limit: 20 });
    expect(res.results[0]).toMatchObject({
      id: 'r1',
      totalAmount: 590,
      subtotal: 500,
      taxAmount: 90,
    });
  });

  it('lists inspected receipts with rejected lines not yet returned', async () => {
    const { qb } = qbMock([
      {
        id: 'gi-2',
        goodsReceiptId: 'g1',
        lineNumber: 2,
        itemCode: 'B',
        itemName: 'Bolt',
        uom: 'Nos',
        receivedQuantity: '50',
        rejectedQuantity: '5',
        unitPrice: '2',
        rejectionReason: 'Thread',
      },
      {
        id: 'gi-1',
        goodsReceiptId: 'g1',
        lineNumber: 1,
        itemCode: 'S',
        itemName: 'Sheet',
        uom: 'Sheets',
        receivedQuantity: '10',
        rejectedQuantity: '3',
        unitPrice: '100',
        rejectionReason: null,
      },
      {
        id: 'gi-9',
        goodsReceiptId: 'g-uninspected',
        lineNumber: 1,
        itemCode: 'X',
        itemName: 'X',
        uom: 'Nos',
        receivedQuantity: '1',
        rejectedQuantity: '1',
        unitPrice: '1',
      },
    ]);
    const grnFind = jest.fn(async () => [
      {
        id: 'g1',
        grnNumber: 'GRN-1',
        grnDate: '2026-12-01',
        vendorId: 'V1',
        vendorName: 'Alpha',
        purchaseOrderNumber: 'PO-1',
        warehouseName: 'Main',
      },
    ]);
    const ds = {
      getRepository: jest.fn((e: unknown) =>
        e === GoodsReceiptItem
          ? { createQueryBuilder: () => qb }
          : e === GoodsReceipt
            ? { find: grnFind }
            : null,
      ),
    };
    const service = new PurchaseReturnService({} as any, ds as any);
    const out = await service.returnableGoodsReceipts();

    expect((grnFind.mock.calls[0] as any)[0].where.qualityCheckCompleted).toBe(true);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ grnNumber: 'GRN-1', vendorId: 'V1', rejectedValue: 310 });
    expect(out[0].lines.map((l) => [l.itemCode, l.rejectedQuantity])).toEqual([
      ['S', 3],
      ['B', 5],
    ]);
  });

  it('returns nothing when no line is waiting', async () => {
    const { qb } = qbMock([]);
    const ds = { getRepository: jest.fn(() => ({ createQueryBuilder: () => qb })) };
    expect(await new PurchaseReturnService({} as any, ds as any).returnableGoodsReceipts()).toEqual(
      [],
    );
  });

  it('shows the debit note and the invoice it is against', async () => {
    const note = {
      id: 'dn-1',
      internalInvoiceNumber: 'DN-202612-00001',
      invoiceType: 'Debit Note',
      status: 'Posted',
      isApproved: true,
      isPostedToAccounting: true,
      journalEntryNumber: 'JE-1',
      totalAmount: '354.00',
      balanceAmount: '0',
      againstInvoiceId: 'inv-1',
    };
    const invoice = {
      id: 'inv-1',
      internalInvoiceNumber: 'PI-1',
      invoiceType: 'Standard',
      status: 'Posted',
      totalAmount: '1180',
      balanceAmount: '826',
      debitNoteAmount: '354',
    };
    const findOne = jest.fn(async ({ where }: any) =>
      where.id === 'dn-1' ? note : where.id === 'inv-1' ? invoice : null,
    );
    const returns = {
      findOne: jest.fn(async () => ({ id: 'r1', debitNoteId: 'dn-1' }) as Partial<PurchaseReturn>),
    };
    const ds = {
      getRepository: jest.fn((e: unknown) => (e === PurchaseInvoice ? { findOne } : null)),
    };
    const view = await new PurchaseReturnService(returns as any, ds as any).debitNote('r1');

    expect(view.debitNote).toMatchObject({
      id: 'dn-1',
      status: 'Posted',
      isPostedToAccounting: true,
      totalAmount: 354,
    });
    expect(view.againstInvoice).toMatchObject({
      id: 'inv-1',
      balanceAmount: 826,
      debitNoteAmount: 354,
    });
  });

  it('has no debit note before dispatch', async () => {
    const returns = { findOne: jest.fn(async () => ({ id: 'r1', debitNoteId: null })) };
    const findOne = jest.fn(async () => null);
    const ds = { getRepository: jest.fn(() => ({ findOne })) };
    expect(await new PurchaseReturnService(returns as any, ds as any).debitNote('r1')).toEqual({
      debitNote: null,
      againstInvoice: null,
    });
    expect(findOne).toHaveBeenCalledWith({ where: { purchaseReturnId: 'r1' } });
  });

  it('a missing return is not found', async () => {
    const returns = { findOne: jest.fn(async () => null) };
    await expect(
      new PurchaseReturnService(returns as any, {} as any).debitNote('x'),
    ).rejects.toThrow(/not found/);
  });
});
