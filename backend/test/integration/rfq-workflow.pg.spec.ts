import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { PurchaseOrder } from '../../src/modules/procurement/entities/purchase-order.entity';
import { PurchaseOrderItem } from '../../src/modules/procurement/entities/purchase-order-item.entity';
import { RFQ } from '../../src/modules/procurement/entities/rfq.entity';
import { VendorQuotation } from '../../src/modules/procurement/entities/vendor-quotation.entity';
import { PurchaseOrderService } from '../../src/modules/procurement/services/purchase-order.service';
import { RFQService } from '../../src/modules/procurement/services/rfq.service';

/**
 * GAP-23 procurement RFQ: draft -> send -> vendor quotes -> compare ->
 * evaluate -> award -> purchase order, isolated per company.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'rfq_workflow_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const inCo = <T>(companyId: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId, userId: 'buyer-1', username: 'buyer', isSystemAdmin: false }, fn);
const asA = <T>(fn: () => Promise<T>) => inCo(A, fn);

describePg('RFQ workflow', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let rfqs: RFQService;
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
    const pos = new PurchaseOrderService(
      ds.getRepository(PurchaseOrder),
      ds.getRepository(PurchaseOrderItem),
    );
    rfqs = new RFQService(ds.getRepository(RFQ), ds.getRepository(VendorQuotation), pos);
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  const draft = () =>
    asA(() =>
      rfqs.create({
        title: 'Stainless sheets',
        department: 'Production',
        responseDeadline: '2027-01-15',
        requiredDeliveryDate: '2027-02-01',
        currency: 'INR',
        items: [
          {
            itemId: 'SS-304',
            itemName: 'SS 304 sheet',
            unit: 'Sheets',
            quantity: 10,
            targetPrice: 900,
            requiredDate: '2027-02-01',
          },
          {
            itemId: 'SS-316',
            itemName: 'SS 316 sheet',
            unit: 'Sheets',
            quantity: 5,
            requiredDate: '2027-02-01',
          },
        ],
        vendors: [
          {
            vendorId: 'V1',
            vendorCode: 'V-001',
            vendorName: 'Alpha Steels',
            email: 'a@example.com',
          },
          { vendorId: 'V2', vendorCode: 'V-002', vendorName: 'Beta Metals' },
        ],
      }),
    );

  it('runs draft -> send -> quotes -> compare -> award -> PO', async () => {
    const rfq = await draft();
    expect(rfq).toMatchObject({ status: 'Draft', estimatedBudget: 9000, currency: 'INR' });
    expect(rfq.items.map((i) => i.id)).toEqual(['line-1', 'line-2']);
    expect(rfq.invitedVendors).toHaveLength(2);

    // Quotes before sending are refused.
    await expect(
      asA(() =>
        rfqs.recordQuote(rfq.id, {
          vendorId: 'V1',
          items: [{ rfqItemId: 'line-1', unitPrice: 1 }],
        }),
      ),
    ).rejects.toThrow(/only after it is sent/);

    const sent = await asA(() => rfqs.sendToVendors(rfq.id));
    expect(sent.status).toBe('Sent');
    expect(sent.invitedVendors.every((v) => v.sentAt)).toBe(true);
    await expect(asA(() => rfqs.update(rfq.id, { title: 'x' }))).rejects.toThrow(/draft/);

    // Uninvited vendor cannot quote.
    await expect(
      asA(() =>
        rfqs.recordQuote(rfq.id, {
          vendorId: 'V9',
          items: [{ rfqItemId: 'line-1', unitPrice: 1 }],
        }),
      ),
    ).rejects.toThrow(/not invited/);

    await asA(() =>
      rfqs.recordQuote(rfq.id, {
        vendorId: 'V1',
        items: [
          { rfqItemId: 'line-1', unitPrice: 850, leadTimeDays: 10 },
          { rfqItemId: 'line-2', unitPrice: 1200, leadTimeDays: 14 },
        ],
        discountPercentage: 10,
        taxAmount: 1000,
      }),
    );
    const two = await asA(() =>
      rfqs.recordQuote(rfq.id, {
        vendorId: 'V2',
        items: [
          { rfqItemId: 'line-1', unitPrice: 800, leadTimeDays: 20 },
          { rfqItemId: 'SS-316', unitPrice: 1300, leadTimeDays: 7 },
        ],
      }),
    );
    expect(two.status).toBe('Responses Received');
    const v1 = two.quotes.find((q) => q.vendorId === 'V1')!;
    // 8500 + 6000 = 14500, -10% = 13050, +1000 tax
    expect(v1).toMatchObject({
      subtotal: 14500,
      discountAmount: 1450,
      totalAmount: 14050,
      status: 'Received',
    });
    expect(two.quotes.find((q) => q.vendorId === 'V2')!.totalAmount).toBe(14500);

    const cmp = await asA(() => rfqs.compareQuotations(rfq.id));
    expect(cmp.items[0]).toMatchObject({ itemId: 'line-1', lowestPrice: 800, highestPrice: 850 });
    expect(cmp.items[0].vendorQuotes.find((v) => v.vendorId === 'V2')!.isLowest).toBe(true);
    expect(cmp.items[1].vendorQuotes.find((v) => v.vendorId === 'V2')!.isFastest).toBe(true);
    expect(cmp.recommendedVendorId).toBe('V1'); // cheapest total

    const evaluated = await asA(() =>
      rfqs.evaluateQuote(rfq.id, two.quotes.find((q) => q.vendorId === 'V2')!.id, { score: 92 }),
    );
    expect(evaluated.status).toBe('Under Evaluation');
    expect((await asA(() => rfqs.compareQuotations(rfq.id))).recommendedVendorId).toBe('V2');

    await expect(asA(() => rfqs.convertToPO(rfq.id))).rejects.toThrow(/must be awarded/);
    const awarded = await asA(() =>
      rfqs.awardRFQ(rfq.id, { vendorId: 'V2', justification: 'Best score' }),
    );
    expect(awarded).toMatchObject({
      status: 'Awarded',
      awardedVendorId: 'V2',
      awardedVendorName: 'Beta Metals',
    });
    expect(awarded.quotes.find((q) => q.vendorId === 'V2')!.status).toBe('Selected');
    expect(awarded.quotes.find((q) => q.vendorId === 'V1')!.status).toBe('Rejected');
    await expect(asA(() => rfqs.awardRFQ(rfq.id, { vendorId: 'V1' }))).rejects.toThrow(
      /cannot be awarded/,
    );

    const converted = await asA(() => rfqs.convertToPO(rfq.id, { deliveryAddress: 'Plant 2' }));
    expect(converted.poNumber).toMatch(/^PO-/);
    expect(converted.rfq).toMatchObject({
      convertedToPOId: converted.poId,
      convertedToPONumber: converted.poNumber,
    });
    const po = await asA(() =>
      ds.getRepository(PurchaseOrder).findOneByOrFail({ id: converted.poId }),
    );
    expect(po).toMatchObject({
      vendorId: 'V2',
      rfqNumber: rfq.rfqNumber,
      deliveryAddress: 'Plant 2',
      companyId: A,
    });
    expect(Number(po.subtotal)).toBe(14500);
    const lines = await asA(() =>
      ds.getRepository(PurchaseOrderItem).find({ where: { purchaseOrderId: po.id } }),
    );
    expect(lines.map((l) => Number(l.orderedQuantity)).sort()).toEqual([10, 5].sort());

    // A second conversion is refused, so no duplicate order.
    await expect(asA(() => rfqs.convertToPO(rfq.id))).rejects.toThrow(/already converted/);
    const stats = await asA(() => rfqs.stats());
    expect(stats.awardedCount).toBe(1);
  });

  it('adds and removes vendors, cancels, and keeps companies apart', async () => {
    const rfq = await draft();
    const added = await asA(() => rfqs.addVendor(rfq.id, { vendorId: 'V3', vendorName: 'Gamma' }));
    expect(added.invitedVendors.map((v) => v.vendorId)).toEqual(['V1', 'V2', 'V3']);
    await expect(asA(() => rfqs.addVendor(rfq.id, { vendorId: 'V3' }))).rejects.toThrow(/already/);
    const removed = await asA(() => rfqs.removeVendor(rfq.id, 'V3'));
    expect(removed.invitedVendors).toHaveLength(2);

    await expect(inCo(B, () => rfqs.findOne(rfq.id))).rejects.toThrow(/not found/);
    expect((await inCo(B, () => rfqs.findAll())).total).toBe(0);

    const cancelled = await asA(() => rfqs.cancel(rfq.id, 'Budget withdrawn'));
    expect(cancelled.status).toBe('Cancelled');
    expect(cancelled.notes).toContain('Budget withdrawn');
    await expect(asA(() => rfqs.sendToVendors(rfq.id))).rejects.toThrow(/only a draft/);
    const list = await asA(() => rfqs.findAll({ status: 'Cancelled' }));
    expect(list.data.map((r) => r.id)).toContain(rfq.id);
  });
});
