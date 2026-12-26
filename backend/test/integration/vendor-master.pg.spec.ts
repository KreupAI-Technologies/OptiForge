import 'reflect-metadata';
import { NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { VendorMaster1797437149161 } from '../../src/database/migrations/1797437149161-VendorMaster';
import { Vendor, VendorStatus } from '../../src/modules/core/entities/vendor.entity';
import { VendorService as CoreVendorService } from '../../src/modules/core/services/vendor.service';
import { Payment } from '../../src/modules/finance/entities/payment.entity';
import { PaymentService } from '../../src/modules/finance/services/payment.service';
import {
  PurchaseInvoice,
  PurchaseInvoiceStatus,
} from '../../src/modules/procurement/entities/purchase-invoice.entity';
import { VendorService as ProcurementVendorService } from '../../src/modules/procurement/services/vendor.service';

/**
 * GAP-23: one vendor master per company. A vendor created in procurement is a
 * party finance can pay, and one created in finance's master is a procurement
 * vendor: same row, same id. The migration merges the old procurement_vendors
 * table into `vendors` and moves document references to the surviving id.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'vendor_master_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(companyId: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId, userId: 'buyer', username: 'buyer', isSystemAdmin: false }, fn);

describePg('One vendor master for procurement and finance', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let core: CoreVendorService;
  let procurement: ProcurementVendorService;
  let payments: PaymentService;
  let n = 0;
  const url = () => {
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    return u.toString();
  };

  /** A posted supplier invoice for the vendor, as procurement leaves it. */
  const postedBill = (
    companyId: string,
    v: { id: string; vendorCode: string; vendorName: string },
    amount: number,
  ) =>
    as(companyId, () =>
      ds.getRepository(PurchaseInvoice).save({
        internalInvoiceNumber: `PI-VM-${++n}`,
        vendorInvoiceNumber: `S-${n}`,
        invoiceDate: '2026-06-15' as any,
        dueDate: '2026-07-15' as any,
        vendorId: v.id,
        vendorName: v.vendorName,
        vendorCode: v.vendorCode,
        items: [],
        totalAmount: amount,
        balanceAmount: amount,
        status: PurchaseInvoiceStatus.POSTED,
        isPostedToAccounting: true,
        isApproved: true,
      } as Partial<PurchaseInvoice>),
    );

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

    core = new CoreVendorService(ds.getRepository(Vendor));
    procurement = new ProcurementVendorService(ds.getRepository(Vendor));
    payments = new PaymentService(ds.getRepository(Payment), ds, {} as any, {} as any);
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('merges procurement_vendors into vendors and moves references to the surviving id', async () => {
    const migration = new VendorMaster1797437149161();
    const qr = ds.createQueryRunner();
    try {
      await migration.down(qr);
      const [c1, c2] = [
        '11111111-1111-4111-8111-111111111111',
        '22222222-2222-4222-8222-222222222222',
      ];
      const [p1, p2, p3, p4] = [
        'aaaaaaaa-0000-4000-8000-000000000001',
        'aaaaaaaa-0000-4000-8000-000000000002',
        'aaaaaaaa-0000-4000-8000-000000000003',
        'aaaaaaaa-0000-4000-8000-000000000004',
      ];
      await qr.query(
        `INSERT INTO vendors (id, "companyId", "vendorCode", "vendorName", status, "gstNumber")
         VALUES ($1, $3, 'VND-001', 'Prime Steel Suppliers', 'Active', NULL),
                ($2, $3, 'FIN-77', 'Bharat Metal Works', 'Active', '24AABCB1234D1ZY')`,
        [c1, c2, A],
      );
      await qr.query(
        `INSERT INTO procurement_vendors (id, "companyId", "vendorCode", "legalName", "tradeName", status, rating,
           "contactPersons", "paymentTerms", categories)
         VALUES ($1, $5, 'vnd-001', 'Prime Steel Suppliers Pvt', 'Prime Steel', 'active', 4.6,
                 '[{"name":"Robert","email":"r@prime.test","phone":"+1-555"}]', '{"terms":"Net 30","days":30}', '["Raw Materials"]'),
                ($2, $5, NULL, 'Fresh Packaging', NULL, 'documentation_pending', 0,
                 '[{"name":"Asha","email":"asha@fresh.test"}]', '{"netDays":45}', NULL),
                ($3, $5, 'PRC-9', 'Bharat Metal', NULL, 'active', 4.0, NULL, NULL, NULL),
                ($4, $6, 'VND-001', 'Prime Steel (B)', NULL, 'on_hold', 0, NULL, NULL, NULL)`,
        [p1, p2, p3, p4, A, B],
      );
      await qr.query(
        `UPDATE procurement_vendors SET "gstNumber" = '24aabcb1234d1zy' WHERE id = $1`,
        [p3],
      );
      await qr.query(
        `CREATE TABLE vendor_ref_probe (doc text, "vendorId" character varying, "supplierId" uuid)`,
      );
      await qr.query(
        `INSERT INTO vendor_ref_probe VALUES ('po-1', $1::text, $1::uuid), ('po-2', $2::text, NULL), ('po-3', $3::text, $3::uuid), ('po-4', $4::text, NULL)`,
        [p1, p2, p3, p4],
      );

      await migration.up(qr);

      const [{ exists }] = await qr.query(
        `SELECT to_regclass('public.procurement_vendors') IS NOT NULL AS exists`,
      );
      expect(exists).toBe(false);
      const probe = Object.fromEntries(
        (
          await qr.query(`SELECT doc, "vendorId", "supplierId"::text AS s FROM vendor_ref_probe`)
        ).map((r: { doc: string; vendorId: string; s: string | null }) => [
          r.doc,
          [r.vendorId, r.s],
        ]),
      );
      // Same code (any case) or same GST in the same company: the finance id survives.
      expect(probe['po-1']).toEqual([c1, c1]);
      expect(probe['po-3']).toEqual([c2, c2]);
      // No match: copied with its own id, so nothing changes.
      expect(probe['po-2']).toEqual([p2, null]);
      expect(probe['po-4']).toEqual([p4, null]);

      const rows: Vendor[] = await qr.query(`SELECT * FROM vendors ORDER BY "vendorName"`);
      const byId = new Map(rows.map((r) => [r.id, r]));
      expect(rows).toHaveLength(4);
      expect(byId.get(c1)).toMatchObject({
        vendorName: 'Prime Steel Suppliers',
        tradeName: 'Prime Steel',
        rating: '4.6',
        paymentTerms: 'Net 30',
        contactPerson: 'Robert',
        email: 'r@prime.test',
        categories: ['Raw Materials'],
      });
      expect(byId.get(c2)).toMatchObject({ vendorCode: 'FIN-77', rating: '4.0' });
      expect(byId.get(p2)).toMatchObject({
        companyId: A,
        vendorName: 'Fresh Packaging',
        status: 'Documentation Pending',
        paymentTerms: 'Net 45',
        paymentTermsDays: 45,
        paymentTermsDetail: { netDays: 45 },
        contactPerson: 'Asha',
      });
      expect(byId.get(p2)!.vendorCode).toMatch(/^VND-[0-9A-F]{8}$/);
      expect(byId.get(p4)).toMatchObject({
        companyId: B,
        vendorCode: 'VND-001',
        status: 'On Hold',
      });

      // The procurement API shows the merged rows in its own shape.
      const seen = await as(A, () => procurement.findOne(A, p2));
      expect(seen).toMatchObject({
        legalName: 'Fresh Packaging',
        status: 'documentation_pending',
        paymentTerms: { netDays: 45 },
      });
    } finally {
      await qr.query(`DROP TABLE IF EXISTS vendor_ref_probe`);
      await qr.query(`DELETE FROM vendors`);
      await qr.release();
    }
  });

  it('a vendor created in procurement is a payee in finance', async () => {
    const v = await as(A, () =>
      procurement.create(A, {
        legalName: 'Kochi Steel Traders',
        tradeName: 'KST',
        gstNumber: '32AAACK1234L1Z5',
        contactPersons: [
          { name: 'Meera', email: 'meera@kst.test', mobile: '+91-98', isPrimary: true },
        ],
        addresses: [
          {
            type: 'registered',
            addressLine1: 'MG Road',
            city: 'Kochi',
            state: 'Kerala',
            pinCode: '682016',
            country: 'India',
          },
        ],
        bankDetails: { bankName: 'SBI', accountNumber: '1234567890', ifscCode: 'SBIN0000001' },
        paymentTerms: { netDays: 45, paymentMethod: 'NEFT' },
        status: 'active',
      }),
    );
    expect(v).toMatchObject({
      legalName: 'Kochi Steel Traders',
      status: 'active',
      vendorCode: 'VND-001',
    });

    // Finance's vendor list (the payment form's party picker) has the same record.
    const list = await as(A, () => core.findAll({}, { limit: 100 }));
    const party = list.data.find((p) => p.id === v.id);
    expect(party).toMatchObject({
      vendorName: 'Kochi Steel Traders',
      status: VendorStatus.ACTIVE,
      contactPerson: 'Meera',
      phone: '+91-98',
      city: 'Kochi',
      paymentTerms: 'Net 45',
      paymentTermsDays: 45,
      bankName: 'SBI',
      ifscCode: 'SBIN0000001',
    });

    // A posted supplier invoice for it is an open item a payment can settle.
    const bill = await postedBill(A, v, 5000);
    const items = await as(A, () => payments.openItems(v.id, 'Vendor'));
    expect(items.find((i) => i.id === bill.id)).toMatchObject({
      source: 'Supplier Invoice',
      balanceAmount: 5000,
    });

    // Another company sees neither the vendor nor its bills.
    await expect(as(B, () => procurement.findOne(B, v.id))).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(
      (await as(B, () => core.findAll({}, { limit: 100 }))).data.map((p) => p.id),
    ).not.toContain(v.id);
    expect(await as(B, () => payments.openItems(v.id, 'Vendor'))).toEqual([]);
  });

  it('a vendor created in the finance master is a procurement vendor', async () => {
    const v = await as(A, () =>
      core.create({
        vendorCode: 'FIN-100',
        vendorName: 'Malabar Gas Burners',
        vendorType: 'Manufacturer',
        status: VendorStatus.ACTIVE,
        email: 'sales@malabar.test',
        paymentTerms: 'Net 30',
      } as any),
    );
    const seen = await as(A, () => procurement.findOne(A, v.id));
    expect(seen).toMatchObject({
      legalName: 'Malabar Gas Burners',
      vendorCode: 'FIN-100',
      status: 'active',
      paymentTerms: { terms: 'Net 30', days: 30 },
    });
    expect(
      (await as(A, () => procurement.findAll(A, { search: 'malabar' }))).data.map((x) => x.id),
    ).toEqual([v.id]);

    // Procurement's onboarding moves the one record finance reads.
    await as(A, () => procurement.update(A, v.id, { status: 'on_hold', rating: 3.5 }));
    expect(await as(A, () => core.findOne(v.id))).toMatchObject({
      status: VendorStatus.ON_HOLD,
      rating: '3.5',
    });
    await expect(as(A, () => procurement.update(A, v.id, { status: 'nonsense' }))).rejects.toThrow(
      /Unknown vendor status/,
    );
    await expect(
      as(A, () => procurement.create(A, { legalName: 'Dup', vendorCode: 'fin-100' })),
    ).rejects.toThrow(/already used/);
    const onboarded = await as(A, () =>
      procurement.completeOnboarding(A, v.id, { completedBy: 'buyer' }),
    );
    expect(onboarded).toMatchObject({ status: 'onboarded', isApproved: true });

    const bill = await postedBill(A, v, 1200);
    expect((await as(A, () => payments.openItems(v.id, 'Vendor'))).map((i) => i.id)).toContain(
      bill.id,
    );
  });
});
