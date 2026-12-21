import 'reflect-metadata';
import { BadRequestException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ProcurementCategory } from '../../src/modules/procurement/entities/procurement-category.entity';
import {
  POStatus,
  PurchaseOrder,
} from '../../src/modules/procurement/entities/purchase-order.entity';
import { PurchaseOrderItem } from '../../src/modules/procurement/entities/purchase-order-item.entity';
import { SavingsInitiative } from '../../src/modules/procurement/entities/savings-initiative.entity';
import { SourcingStrategy } from '../../src/modules/procurement/entities/sourcing-strategy.entity';
import { ProcurementCategoryService } from '../../src/modules/procurement/services/procurement-category.service';

/**
 * Category management: supplier assignments, budget, and analytics computed
 * from real purchase orders, savings initiatives and sourcing strategies.
 * Set TENANT_TEST_DATABASE_URL to run it.
 */
const url = process.env.TENANT_TEST_DATABASE_URL;
const describePg = url ? describe : describe.skip;

describePg('ProcurementCategoryService on a real PostgreSQL', () => {
  let ds: DataSource;
  let service: ProcurementCategoryService;
  let n = 0;
  const C = 'company-a';

  const po = (
    vendorId: string,
    total: number,
    status: POStatus,
    date = '2026-03-01',
    companyId = C,
  ) => {
    n++;
    return ds.getRepository(PurchaseOrder).save({
      companyId,
      poNumber: `PO-${n}`,
      poDate: date,
      deliveryDate: date,
      vendorId,
      vendorName: `Vendor ${vendorId}`,
      deliveryAddress: 'Plant 1',
      buyerId: 'b1',
      buyerName: 'Buyer',
      department: 'Production',
      status,
      currency: 'INR',
      exchangeRate: 1,
      totalAmount: total,
    } as any);
  };

  beforeAll(async () => {
    ds = new DataSource({
      type: 'postgres',
      url,
      entities: [
        ProcurementCategory,
        PurchaseOrder,
        PurchaseOrderItem,
        SavingsInitiative,
        SourcingStrategy,
      ],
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
    service = new ProcurementCategoryService(
      ds.getRepository(ProcurementCategory),
      ds.getRepository(PurchaseOrder),
      ds.getRepository(SavingsInitiative),
      ds.getRepository(SourcingStrategy),
    );
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it('assigns suppliers, sets the budget, and reports analytics from real records', async () => {
    const cat = await service.create(C, {
      name: 'Sheet Metal',
      budget: 1000,
      spent: 250,
      savingsTarget: 100,
      actualSavings: 40,
    });
    expect(cat.supplierAssignments).toEqual([]);

    const assigned = await service.assignSuppliers(C, cat.id, {
      suppliers: [
        { vendorId: 'V1', vendorName: 'Steel Co', role: 'primary', allocationPct: 70 },
        { vendorId: 'V2', role: 'secondary', allocationPct: 30 },
      ],
    });
    expect(assigned.suppliers).toBe(2);
    expect((await service.findOne(C, cat.id)).supplierAssignments).toHaveLength(2);

    const budgeted = await service.setBudget(C, cat.id, { budget: 2000, savingsTarget: 200 });
    expect(Number(budgeted.budget)).toBe(2000);
    expect(Number(budgeted.savingsTarget)).toBe(200);

    await po('V1', 600, POStatus.APPROVED);
    await po('V1', 400, POStatus.CLOSED);
    await po('V2', 100, POStatus.FULLY_RECEIVED);
    await po('V2', 9999, POStatus.DRAFT); // not committed
    await po('V2', 9999, POStatus.CANCELLED); // not committed
    await po('V1', 9999, POStatus.APPROVED, '2025-06-01'); // last year
    await po('V3', 9999, POStatus.APPROVED); // not assigned
    await po('V1', 9999, POStatus.APPROVED, '2026-03-01', 'company-b'); // other company

    await ds.getRepository(SavingsInitiative).save([
      {
        companyId: C,
        title: 'Renegotiate steel',
        category: 'Sheet Metal',
        targetSavings: 100,
        actualSavings: 40,
      },
      { companyId: C, title: 'Other', category: 'Electronics', targetSavings: 1, actualSavings: 1 },
    ] as any);
    await ds.getRepository(SourcingStrategy).save([
      {
        companyId: C,
        name: 'Dual source steel',
        category: 'Sheet Metal',
        strategyType: 'sourcing_project',
      },
      { companyId: 'company-b', name: 'Foreign', category: 'Sheet Metal' },
    ] as any);

    const a = await service.analytics(C, cat.id, new Date('2026-12-16T00:00:00Z'));
    expect(a.supplierSpendYtd).toBe(1100);
    expect(a.purchaseOrderCount).toBe(3);
    expect(a.supplierSpend.map((s) => [s.vendorId, s.spend, s.orders, s.role])).toEqual([
      ['V1', 1000, 2, 'primary'],
      ['V2', 100, 1, 'secondary'],
    ]);
    expect(a.supplierSpend[0].vendorName).toBe('Steel Co');
    expect(a.supplierSpend[1].vendorName).toBe('Vendor V2');
    // Utilisation from live supplier spend (1100 of 2000), not the stored `spent`.
    expect(a.budgetUtilizationPct).toBe(55);
    expect(a.savingsAchievementPct).toBe(20);
    expect(a.savingsInitiatives.map((i) => i.title)).toEqual(['Renegotiate steel']);
    expect(a.sourcingStrategies.map((s) => s.name)).toEqual(['Dual source steel']);

    const o = await service.overview(C, new Date('2026-12-16T00:00:00Z'));
    const row = o.categories.find((r) => r.id === cat.id)!;
    expect(row).toMatchObject({
      spentYtd: 1100,
      orders: 3,
      utilization: 55,
      actualSavings: 40,
      initiatives: 1,
    });
    expect(row.monthly.map((m) => m.month)).toEqual(['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);
  });

  it('refuses duplicate suppliers, two primaries and over-allocation', async () => {
    const cat = await service.create(C, { name: 'Electronics' });
    await expect(
      service.assignSuppliers(C, cat.id, {
        suppliers: [
          { vendorId: 'V1', role: 'primary' },
          { vendorId: 'V1', role: 'backup' },
        ],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.assignSuppliers(C, cat.id, {
        suppliers: [
          { vendorId: 'V1', role: 'primary' },
          { vendorId: 'V2', role: 'primary' },
        ],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.assignSuppliers(C, cat.id, {
        suppliers: [
          { vendorId: 'V1', role: 'primary', allocationPct: 80 },
          { vendorId: 'V2', role: 'secondary', allocationPct: 30 },
        ],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
