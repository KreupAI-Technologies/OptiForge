import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { Item, ItemType } from '../../src/modules/core/entities/item.entity';
import { PurchaseOrderItem } from '../../src/modules/procurement/entities/purchase-order-item.entity';
import {
  POStatus,
  POType,
  PurchaseOrder,
} from '../../src/modules/procurement/entities/purchase-order.entity';
import {
  ContractStatus,
  VendorContract,
} from '../../src/modules/procurement/entities/vendor-contract.entity';
import { SpendAnalysisService } from '../../src/modules/procurement/services/spend-analysis.service';

/**
 * Spend analysis computed from real purchase orders (it used to show 200
 * random records). Set TENANT_TEST_DATABASE_URL to run it.
 */
const url = process.env.TENANT_TEST_DATABASE_URL;
const describePg = url ? describe : describe.skip;

describePg('SpendAnalysisService on a real PostgreSQL', () => {
  let ds: DataSource;
  let service: SpendAnalysisService;
  let n = 0;

  const po = async (p: {
    vendor: string;
    date: string;
    status?: POStatus;
    type?: POType;
    lines: Array<{ item?: string; amount: number }>;
    currency?: string;
    exchangeRate?: number;
  }) => {
    n++;
    const order = await ds.getRepository(PurchaseOrder).save({
      poNumber: `PO-${n}`,
      poDate: p.date,
      deliveryDate: p.date,
      vendorId: p.vendor,
      vendorName: `Vendor ${p.vendor}`,
      deliveryAddress: 'Plant 1',
      buyerId: 'b1',
      buyerName: 'Buyer',
      department: 'Production',
      status: p.status ?? POStatus.APPROVED,
      poType: p.type ?? POType.STANDARD,
      currency: p.currency ?? 'INR',
      exchangeRate: p.exchangeRate ?? 1,
    } as any);
    await ds.getRepository(PurchaseOrderItem).save(
      p.lines.map((l, i) => ({
        purchaseOrderId: order.id,
        lineNumber: i + 1,
        itemId: l.item ?? 'not-in-item-master',
        itemCode: 'X',
        itemName: 'X',
        uom: 'Nos',
        orderedQuantity: 1,
        unitPrice: l.amount,
        netUnitPrice: l.amount,
        lineTotal: l.amount,
        totalAmount: l.amount,
      })) as any,
    );
  };

  beforeAll(async () => {
    ds = new DataSource({
      type: 'postgres',
      url,
      entities: [Item, PurchaseOrder, PurchaseOrderItem, VendorContract],
      synchronize: true,
      dropSchema: true,
    });
    await ds.initialize();
    await ds.query(`
      DO $$ DECLARE r record; BEGIN
        FOR r IN SELECT conrelid::regclass AS t, conname FROM pg_constraint
                  WHERE contype = 'f' AND connamespace = 'public'::regnamespace LOOP
          EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.t, r.conname);
        END LOOP;
      END $$;`);
    service = new SpendAnalysisService(ds.getRepository(PurchaseOrderItem));

    const steel = await ds.getRepository(Item).save({
      itemCode: 'STEEL',
      itemName: 'Steel sheet',
      itemType: ItemType.RAW_MATERIAL,
      category: 'Sheet Metal',
    } as any);
    await ds.getRepository(VendorContract).save({
      contractNumber: 'C-1',
      title: 'Steel supply',
      vendorId: 'A',
      vendorName: 'Vendor A',
      status: ContractStatus.ACTIVE,
      startDate: new Date('2026-01-01'),
      endDate: new Date('2026-12-31'),
    } as any);

    // This year (Jul–Sep 2026)
    await po({ vendor: 'A', date: '2026-07-10', lines: [{ item: steel.id, amount: 600 }] });
    await po({ vendor: 'B', date: '2026-08-05', lines: [{ amount: 300 }, { amount: 100 }] });
    await po({
      vendor: 'B',
      date: '2026-09-01',
      status: POStatus.DRAFT,
      lines: [{ amount: 9999 }],
    });
    await po({
      vendor: 'B',
      date: '2026-09-02',
      status: POStatus.CANCELLED,
      lines: [{ amount: 9999 }],
    });
    // Previous window (Apr–Jun 2026) and last year (Jul–Sep 2025)
    await po({ vendor: 'A', date: '2026-05-01', lines: [{ item: steel.id, amount: 400 }] });
    await po({ vendor: 'A', date: '2025-08-01', lines: [{ item: steel.id, amount: 800 }] });
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it('totals only approved-or-later POs in range, with real YoY and compliance', async () => {
    const o = await service.getSpendOverview('2026-07-01', '2026-09-30');
    expect(o.totalSpend).toBe(1000);
    expect(o.transactionCount).toBe(3);
    expect(o.vendorCount).toBe(2);
    expect(o.contractCompliance).toBe(33); // 1 of 3 lines is under a contract
    expect(o.yearOverYearChange).toBe(25); // 800 -> 1000
    expect(o.spendByCategory.map((c) => c.value).sort()).toEqual(['Sheet Metal', 'Uncategorised']);
  });

  it('gives vendor trend against the previous window and no invented payment score', async () => {
    const vendors = await service.getVendorAnalysis('2026-07-01', '2026-09-30');
    const a = vendors.find((v) => v.vendorId === 'A')!;
    const b = vendors.find((v) => v.vendorId === 'B')!;
    expect(a.totalSpend).toBe(600);
    expect(a.trend).toBe(50); // 400 -> 600
    expect(b.trend).toBeNull(); // no spend before
    expect(a.paymentPerformance).toBeNull();
    expect(a.contractCompliance).toBe(100);
  });

  it('returns the same numbers on every call', async () => {
    const one = await service.getSpendOverview('2026-07-01', '2026-09-30');
    const two = await service.getSpendOverview('2026-07-01', '2026-09-30');
    expect(two).toEqual(one);
  });

  it('flags non-contract spend as maverick', async () => {
    const m = await service.getMaverickSpending('2026-07-01', '2026-09-30');
    expect(m.totalMaverickSpend).toBe(400);
    expect(m.byReason.no_contract.count).toBe(2);
  });

  it('converts to base currency, keeps item categories apart, judges contracts as of the PO date', async () => {
    const copper = await ds.getRepository(Item).save({
      itemCode: 'CU',
      itemName: 'Copper',
      itemType: ItemType.RAW_MATERIAL,
      category: 'Copper',
    } as any);
    const steel = await ds.getRepository(Item).findOneByOrFail({ itemCode: 'STEEL' });
    await ds.getRepository(VendorContract).save({
      contractNumber: 'C-2',
      title: 'Copper supply',
      vendorId: 'D',
      vendorName: 'Vendor D',
      status: ContractStatus.TERMINATED,
      startDate: new Date('2027-01-01'),
      endDate: new Date('2027-12-31'),
      terminationDate: new Date('2027-06-01'),
    } as any);
    await po({
      vendor: 'D',
      date: '2027-03-01',
      currency: 'USD',
      exchangeRate: 83,
      lines: [{ item: copper.id, amount: 100 }],
    });
    await po({ vendor: 'D', date: '2027-07-01', lines: [{ item: steel.id, amount: 700 }] });

    const o = await service.getSpendOverview('2027-01-01', '2027-12-31');
    expect(o.totalSpend).toBe(8300 + 700); // USD 100 at 83, not 100 + 700
    // In force on 2027-03-01, terminated before 2027-07-01.
    expect(o.contractCompliance).toBe(50);
    const cats = await service.getCategoryAnalysis('2027-01-01', '2027-12-31');
    expect(cats.map((c) => [c.categoryName, c.totalSpend])).toEqual([
      ['Copper', 8300],
      ['Sheet Metal', 700],
    ]);
  });

  it('is empty, not random, when there are no POs', async () => {
    const o = await service.getSpendOverview('2020-01-01', '2020-12-31');
    expect(o.totalSpend).toBe(0);
    expect(o.yearOverYearChange).toBeNull();
  });
});
