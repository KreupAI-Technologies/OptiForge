import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import {
  GoodsReceipt,
  GRNStatus,
} from '../../src/modules/procurement/entities/goods-receipt.entity';
import {
  GoodsReceiptItem,
  GRNItemStatus,
} from '../../src/modules/procurement/entities/goods-receipt-item.entity';
import {
  POStatus,
  PurchaseOrder,
} from '../../src/modules/procurement/entities/purchase-order.entity';
import { PurchaseOrderItem } from '../../src/modules/procurement/entities/purchase-order-item.entity';
import { PurchaseInvoice } from '../../src/modules/procurement/entities/purchase-invoice.entity';
import {
  PurchaseReturn,
  PurchaseReturnStatus,
} from '../../src/modules/procurement/entities/purchase-return.entity';
import { GoodsReceiptService } from '../../src/modules/procurement/services/goods-receipt.service';
import { PurchaseReturnService } from '../../src/modules/procurement/services/purchase-return.service';
import { PurchaseReturnQueryDto } from '../../src/modules/procurement/dto';

/**
 * GAP-23 receiving: inspection accepts/rejects each received line, the
 * rejected goods go back to the vendor on a purchase return that runs
 * draft -> submit -> approve -> dispatch -> complete (credit note).
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'grn_inspection_return_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(fn: () => Promise<T>, companyId = A) =>
  TenantContext.run({ companyId, userId: 'qc', username: 'qc', isSystemAdmin: false }, fn);

describePg('GRN inspection and purchase return', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let grns: GoodsReceiptService;
  let returns: PurchaseReturnService;
  let n = 0;
  const url = () => {
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    return u.toString();
  };

  beforeAll(async () => {
    admin = new DataSource({ type: 'postgres', url: baseUrl });
    await admin.initialize();
    await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${DB}`);
    installTenantQueryFilter();
    ds = new DataSource({
      type: 'postgres',
      url: url(),
      entities: [ENTITIES_GLOB],
      migrations: [MIGRATIONS_GLOB],
      migrationsTableName: MIGRATIONS_TABLE,
      subscribers: [TenantSubscriber],
      extra: { max: 8 },
    });
    await ds.initialize();
    await ds.runMigrations({ transaction: 'each' });
    for (const id of [A, B]) {
      await ds.query(`INSERT INTO core_companies (id, name, "taxId") VALUES ($1, $2, $3)`, [
        id,
        id,
        id,
      ]);
    }
    grns = new GoodsReceiptService(
      ds.getRepository(GoodsReceipt),
      ds.getRepository(GoodsReceiptItem),
      ds.getRepository(PurchaseInvoice),
      { emitGoodsReceived: jest.fn() } as any,
      ds,
      {} as any,
    );
    returns = new PurchaseReturnService(ds.getRepository(PurchaseReturn), ds);
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  const receipt = () =>
    as(async () => {
      n++;
      const g = await ds.getRepository(GoodsReceipt).save({
        grnNumber: `GRN-T-${n}`,
        grnDate: '2026-12-01' as any,
        receiptDateTime: new Date(),
        vendorId: 'V1',
        vendorName: 'Alpha Steels',
        vendorCode: 'V-001',
        warehouseName: 'Main',
        warehouseId: 'WH-1',
        receivedBy: 'u1',
        receivedByName: 'Store keeper',
        purchaseOrderNumber: 'PO-1',
        status: GRNStatus.QUALITY_CHECK_PENDING,
      } as any);
      const items = await ds.getRepository(GoodsReceiptItem).save([
        {
          goodsReceiptId: g.id,
          lineNumber: 1,
          itemId: 'SS-304',
          itemCode: 'SS-304',
          itemName: 'SS 304 sheet',
          uom: 'Sheets',
          orderedQuantity: 10,
          receivedQuantity: 10,
          unitPrice: 100,
          taxAmount: 180,
          lineTotal: 1000,
          totalAmount: 1180,
        },
        {
          goodsReceiptId: g.id,
          lineNumber: 2,
          itemId: 'BOLT',
          itemCode: 'BOLT',
          itemName: 'Bolt',
          uom: 'Nos',
          orderedQuantity: 50,
          receivedQuantity: 50,
          unitPrice: 2,
          lineTotal: 100,
          totalAmount: 100,
        },
      ] as any);
      return { grn: g, sheet: items[0], bolt: items[1] };
    });

  it('inspects lines, returns the rejected goods and closes the return with a credit note', async () => {
    const { grn, sheet, bolt } = await receipt();

    // Returning before inspection is refused.
    await expect(
      as(() => returns.createFromGoodsReceipt(grn.id, { reason: 'bad' })),
    ).rejects.toThrow(/Inspect/);

    // Quantities must add up to what was received, and rejects need a reason.
    await expect(
      as(() =>
        grns.qualityCheck(grn.id, {
          items: [
            { itemId: sheet.id, acceptedQuantity: 7, rejectedQuantity: 2, rejectionReason: 'x' },
            { itemId: bolt.id, acceptedQuantity: 50, rejectedQuantity: 0 },
          ],
        }),
      ),
    ).rejects.toThrow(/must equal received/);
    await expect(
      as(() =>
        grns.qualityCheck(grn.id, {
          items: [
            { itemId: sheet.id, acceptedQuantity: 7, rejectedQuantity: 3 },
            { itemId: bolt.id, acceptedQuantity: 50, rejectedQuantity: 0 },
          ],
        }),
      ),
    ).rejects.toThrow(/reason/);
    await expect(
      as(() =>
        grns.qualityCheck(grn.id, {
          items: [{ itemId: sheet.id, acceptedQuantity: 10, rejectedQuantity: 0 }],
        }),
      ),
    ).rejects.toThrow(/Inspect every line/);

    const inspected = await as(() =>
      grns.qualityCheck(grn.id, {
        items: [
          {
            itemId: sheet.id,
            acceptedQuantity: 7,
            rejectedQuantity: 3,
            rejectionReason: 'Scratched surface',
          },
          { itemId: bolt.id, acceptedQuantity: 50, rejectedQuantity: 0, result: 'Passed' },
        ],
        overallNotes: 'Sheets partly scratched',
      }),
    );
    expect(inspected).toMatchObject({
      status: GRNStatus.PARTIALLY_ACCEPTED,
      qualityCheckPassed: true,
      totalAcceptedAmount: 800,
    });
    expect(
      inspected.items!.map((i) => [i.itemCode, i.acceptedQuantity, i.rejectedQuantity, i.status]),
    ).toEqual([
      ['SS-304', 7, 3, GRNItemStatus.PARTIALLY_ACCEPTED],
      ['BOLT', 50, 0, GRNItemStatus.ACCEPTED],
    ]);

    // The screen offers this receipt's rejected line for return; other companies do not see it.
    const returnable = await as(() => returns.returnableGoodsReceipts());
    expect(returnable.find((g) => g.id === grn.id)).toMatchObject({
      grnNumber: grn.grnNumber,
      rejectedValue: 300,
    });
    expect(returnable.find((g) => g.id === grn.id)!.lines.map((l) => l.itemCode)).toEqual([
      'SS-304',
    ]);
    expect(
      (await as(() => returns.returnableGoodsReceipts(), B)).find((g) => g.id === grn.id),
    ).toBeUndefined();

    const ret = await as(() =>
      returns.createFromGoodsReceipt(grn.id, { reason: 'Rejected at inspection' }),
    );
    expect(
      (await as(() => returns.returnableGoodsReceipts())).find((g) => g.id === grn.id),
    ).toBeUndefined();
    // 3 x 100 + pro-rata tax 180 * 3/10
    expect(ret).toMatchObject({
      status: PurchaseReturnStatus.DRAFT,
      goodsReceiptNumber: grn.grnNumber,
      vendorId: 'V1',
      totalAmount: 354,
    });
    expect((ret.items as any[]).map((i) => [i.itemCode, i.returnQuantity, i.returnReason])).toEqual(
      [['SS-304', 3, 'Scratched surface']],
    );

    const after = await as(() => grns.findOne(grn.id));
    expect(after.items!.find((i) => i.itemCode === 'SS-304')).toMatchObject({
      isReturnedToVendor: true,
      purchaseReturnNumber: ret.returnNumber,
    });
    // Nothing left to return, and the returned line cannot be re-inspected.
    await expect(
      as(() => returns.createFromGoodsReceipt(grn.id, { reason: 'again' })),
    ).rejects.toThrow(/Nothing rejected/);
    await expect(
      as(() =>
        grns.qualityCheck(grn.id, {
          items: [{ itemId: sheet.id, acceptedQuantity: 10, rejectedQuantity: 0 }],
        }),
      ),
    ).rejects.toThrow(/already been returned/);

    await expect(as(() => returns.dispatch(ret.id, {}))).rejects.toThrow(/cannot be dispatched/);
    await as(() => returns.submit(ret.id));
    await as(() => returns.approve(ret.id, 'ok'));
    await expect(as(() => returns.update(ret.id, {} as any))).rejects.toThrow(/Only a draft/);
    const shipped = await as(() =>
      returns.dispatch(ret.id, { transporterName: 'FastMove', lrNumber: 'LR-9' }),
    );
    expect(shipped.status).toBe(PurchaseReturnStatus.DISPATCHED);
    // A draft supplier debit note for the return; rejected goods never went
    // into stock, so nothing is queued to leave it.
    expect(shipped.debitNoteNumber).toMatch(/^DN-/);
    const debitNote = await as(() =>
      ds.getRepository(PurchaseInvoice).findOneByOrFail({ id: shipped.debitNoteId! }),
    );
    expect(debitNote).toMatchObject({
      invoiceType: 'Debit Note',
      status: 'Draft',
      purchaseReturnId: ret.id,
      vendorId: 'V1',
    });
    expect(Number(debitNote.totalAmount)).toBe(354);
    const view = await as(() => returns.debitNote(ret.id));
    expect(view.debitNote).toMatchObject({
      id: shipped.debitNoteId,
      status: 'Draft',
      totalAmount: 354,
    });
    expect(view.againstInvoice).toBeNull();

    // The list filters by status and text, pages, and stays inside the company.
    const listed = await as(() =>
      returns.findAll(
        Object.assign(new PurchaseReturnQueryDto(), {
          status: PurchaseReturnStatus.DISPATCHED,
          search: ret.returnNumber,
        }),
      ),
    );
    expect(listed.results.map((r) => r.id)).toEqual([ret.id]);
    expect(listed.pagination.total).toBe(1);
    const drafts = await as(() =>
      returns.findAll(
        Object.assign(new PurchaseReturnQueryDto(), {
          status: PurchaseReturnStatus.DRAFT,
          search: ret.returnNumber,
        }),
      ),
    );
    expect(drafts.results).toHaveLength(0);
    expect(await as(() => returns.vendors())).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ vendorId: 'V1', vendorName: 'Alpha Steels' }),
      ]),
    );
    expect((await as(() => returns.vendors(), B)).some((v) => v.vendorId === 'V1')).toBe(false);
    expect(
      (await as(() => returns.findAll(new PurchaseReturnQueryDto()), B)).results.some(
        (r) => r.id === ret.id,
      ),
    ).toBe(false);
    expect(shipped.isInventoryAdjusted).toBe(false);
    await expect(as(() => returns.dispatch(ret.id, {}))).rejects.toThrow(/cannot be dispatched/);
    await expect(as(() => returns.cancel(ret.id))).rejects.toThrow(/cannot be cancelled/);
    await expect(
      as(() => returns.complete(ret.id, { creditNoteNumber: 'CN-1', creditNoteAmount: 999 })),
    ).rejects.toThrow(/exceeds/);
    // The vendor confirms receipt; only a dispatched return can be marked so.
    const received = await as(() =>
      returns.vendorReceived(ret.id, { reference: 'VGRN-7', remarks: 'Counted' }),
    );
    expect(received).toMatchObject({
      status: PurchaseReturnStatus.RECEIVED_BY_VENDOR,
      vendorAcknowledgmentReference: 'VGRN-7',
    });
    expect(received.vendorAcknowledgedBy).toBeTruthy();
    expect(received.vendorAcknowledgedAt).toBeTruthy();
    await expect(as(() => returns.vendorReceived(ret.id, {}))).rejects.toThrow(
      /cannot be marked received/,
    );
    const done = await as(() =>
      returns.complete(ret.id, { creditNoteNumber: 'CN-1', creditNoteAmount: 354 }),
    );
    expect(done).toMatchObject({
      status: PurchaseReturnStatus.COMPLETED,
      isCreditNoteReceived: true,
      creditNoteNumber: 'CN-1',
    });

    await expect(as(() => returns.findOne(ret.id), B)).rejects.toThrow(/not found/);
  });

  it('a fully rejected receipt cannot post, and a cancelled return frees the lines again', async () => {
    const { grn, sheet, bolt } = await receipt();
    const inspected = await as(() =>
      grns.qualityCheck(grn.id, {
        items: [
          {
            itemId: sheet.id,
            acceptedQuantity: 0,
            rejectedQuantity: 10,
            rejectionReason: 'Wrong grade',
          },
          { itemId: bolt.id, acceptedQuantity: 0, rejectedQuantity: 50, notes: 'Wrong thread' },
        ],
      }),
    );
    expect(inspected).toMatchObject({ status: GRNStatus.REJECTED, qualityCheckPassed: false });
    await expect(as(() => grns.postToInventory(grn.id))).rejects.toThrow(/Quality check must pass/);

    const ret = await as(() =>
      returns.createFromGoodsReceipt(grn.id, { reason: 'Wrong material' }),
    );
    expect(Number(ret.totalAmount)).toBe(1280);
    const returned = await as(() => grns.findOne(grn.id));
    expect(returned.items!.every((i) => i.status === GRNItemStatus.RETURNED)).toBe(true);

    await as(() => returns.cancel(ret.id));
    const freed = await as(() => grns.findOne(grn.id));
    expect(
      freed.items!.every((i) => !i.isReturnedToVendor && i.status === GRNItemStatus.REJECTED),
    ).toBe(true);
    const again = await as(() =>
      returns.createFromGoodsReceipt(grn.id, { reason: 'Wrong material' }),
    );
    expect(again.returnNumber).not.toBe(ret.returnNumber);
  });

  it('receives against an approved PO, capped at the open quantity, and moves the PO', async () => {
    const { po, line } = await as(async () => {
      const order = await ds.getRepository(PurchaseOrder).save({
        poNumber: 'PO-RCV-1',
        poDate: '2026-12-01',
        deliveryDate: '2026-12-20',
        vendorId: 'V1',
        vendorName: 'Alpha Steels',
        deliveryAddress: 'Plant',
        buyerId: 'b',
        buyerName: 'Buyer',
        status: POStatus.DRAFT,
        currency: 'INR',
      } as any);
      const [l] = await ds.getRepository(PurchaseOrderItem).save([
        {
          purchaseOrderId: order.id,
          lineNumber: 1,
          itemId: 'SS-304',
          itemCode: 'SS-304',
          itemName: 'Sheet',
          uom: 'Sheets',
          orderedQuantity: 10,
          pendingQuantity: 10,
          unitPrice: 100,
          netUnitPrice: 100,
          lineTotal: 1000,
          taxAmount: 180,
          totalAmount: 1180,
        },
      ] as any);
      return { po: order, line: l };
    });
    const body = (qty: number) => ({
      purchaseOrderId: po.id,
      warehouseId: 'WH-1',
      warehouseName: 'Main',
      items: [{ poItemId: line.id, receivedQuantity: qty }],
    });
    await expect(as(() => grns.createFromPurchaseOrder(body(4)))).rejects.toThrow(/approved order/);
    await ds.query(`UPDATE purchase_orders SET status = 'Approved' WHERE id = $1`, [po.id]);

    const slip = body(4);
    const first = await as(() =>
      grns.createFromPurchaseOrder({
        ...slip,
        vehicleNumber: 'TN37AB1234',
        lrNumber: 'LR-9',
        gateEntryNumber: 'GE-7',
        invoiceValue: 472,
        items: [{ ...slip.items[0], batchNumber: 'B1', lotNumber: 'L1', binLocation: 'A-01' }],
      }),
    );
    // What the receipt form asks about the delivery comes back with the receipt.
    expect(first).toMatchObject({
      vehicleNumber: 'TN37AB1234',
      lrNumber: 'LR-9',
      gateEntryNumber: 'GE-7',
      invoiceValue: 472,
    });
    expect(first.items![0]).toMatchObject({
      batchNumber: 'B1',
      lotNumber: 'L1',
      binLocation: 'A-01',
    });
    expect(first).toMatchObject({
      status: GRNStatus.QUALITY_CHECK_PENDING,
      poNumber: 'PO-RCV-1',
      vendorId: 'V1',
      totalReceivedAmount: 472,
    });
    expect(first.items![0]).toMatchObject({
      itemCode: 'SS-304',
      orderedQuantity: 10,
      receivedQuantity: 4,
      unitPrice: 100,
    });
    expect((await ds.getRepository(PurchaseOrder).findOneByOrFail({ id: po.id })).status).toBe(
      POStatus.PARTIALLY_RECEIVED,
    );

    await expect(as(() => grns.createFromPurchaseOrder(body(7)))).rejects.toThrow(
      /only 6 is still open/,
    );
    await as(() => grns.createFromPurchaseOrder(body(6)));
    const done = await ds.getRepository(PurchaseOrderItem).findOneByOrFail({ id: line.id });
    expect([Number(done.receivedQuantity), Number(done.pendingQuantity)]).toEqual([10, 0]);
    expect((await ds.getRepository(PurchaseOrder).findOneByOrFail({ id: po.id })).status).toBe(
      POStatus.FULLY_RECEIVED,
    );
    await expect(as(() => grns.createFromPurchaseOrder(body(1)))).rejects.toThrow(/approved order/);
  });
});
