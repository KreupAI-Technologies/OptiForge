import 'reflect-metadata';
import { BadRequestException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import {
  PRStatus,
  PurchaseRequisition,
} from '../../src/modules/procurement/entities/purchase-requisition.entity';
import { SupplierPortalCatalogItem } from '../../src/modules/procurement/entities/supplier-portal-catalog-item.entity';
import { MarketplaceService } from '../../src/modules/procurement/services/marketplace.service';
import { PurchaseRequisitionService } from '../../src/modules/procurement/services/purchase-requisition.service';

/**
 * E-marketplace: browse active supplier catalogue items and check a cart out
 * into a draft purchase requisition priced from the catalogue.
 * Set TENANT_TEST_DATABASE_URL to run it.
 */
const url = process.env.TENANT_TEST_DATABASE_URL;
const describePg = url ? describe : describe.skip;

describePg('MarketplaceService on a real PostgreSQL', () => {
  let ds: DataSource;
  let service: MarketplaceService;
  const C = 'company-a';
  let bolt: SupplierPortalCatalogItem;
  let nut: SupplierPortalCatalogItem;
  let old: SupplierPortalCatalogItem;
  let foreign: SupplierPortalCatalogItem;

  beforeAll(async () => {
    ds = new DataSource({
      type: 'postgres',
      url,
      entities: [SupplierPortalCatalogItem, PurchaseRequisition],
      synchronize: true,
      dropSchema: true,
    });
    await ds.initialize();
    service = new MarketplaceService(
      ds.getRepository(SupplierPortalCatalogItem),
      new PurchaseRequisitionService(ds.getRepository(PurchaseRequisition)),
    );
    const repo = ds.getRepository(SupplierPortalCatalogItem);
    bolt = await repo.save({
      companyId: C,
      supplierId: 'V1',
      supplierName: 'Fasteners Ltd',
      sku: 'BOLT-M8',
      name: 'Hex bolt M8',
      category: 'Fasteners',
      uom: 'PCS',
      unitPrice: 2.5,
      leadTimeDays: 10,
    } as any);
    nut = await repo.save({
      companyId: C,
      supplierId: 'V2',
      supplierName: 'Nuts Inc',
      sku: 'NUT-M8',
      name: 'Hex nut M8',
      category: 'Fasteners',
      uom: 'PCS',
      unitPrice: 0.4,
    } as any);
    old = await repo.save({
      companyId: C,
      supplierId: 'V1',
      supplierName: 'Fasteners Ltd',
      sku: 'OLD',
      name: 'Discontinued washer',
      status: 'discontinued',
      unitPrice: 1,
    } as any);
    foreign = await repo.save({
      companyId: 'company-b',
      supplierId: 'V9',
      supplierName: 'Other',
      sku: 'X',
      name: 'Hex bolt other company',
      unitPrice: 1,
    } as any);
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it("lists only the company's active catalogue items, with search", async () => {
    const all = await service.listCatalog(C);
    expect(all.map((c) => c.sku).sort()).toEqual(['BOLT-M8', 'NUT-M8']);
    const found = await service.listCatalog(C, { search: 'bolt' });
    expect(found.map((c) => c.sku)).toEqual(['BOLT-M8']);
  });

  it('checks a cart out into a draft requisition priced from the catalogue', async () => {
    const pr = await TenantContext.run(
      { companyId: C, userId: 'u1', username: 'buyer1', isSystemAdmin: false },
      () =>
        service.checkout(
          C,
          {
            items: [
              { catalogItemId: bolt.id, quantity: 100 },
              { catalogItemId: nut.id, quantity: 50 },
              { catalogItemId: bolt.id, quantity: 20 },
            ],
            department: 'Maintenance',
          },
          new Date('2026-12-16T00:00:00Z'),
        ),
    );
    expect(pr.status).toBe(PRStatus.DRAFT);
    expect(pr.prNumber).toMatch(/^PR-/);
    expect(pr.requesterName).toBe('buyer1');
    expect(Number(pr.totalAmount)).toBe(320);
    const saved = await ds.getRepository(PurchaseRequisition).findOneByOrFail({ id: pr.id });
    expect(saved.items).toHaveLength(2);
    expect(saved.items[0]).toMatchObject({
      itemCode: 'BOLT-M8',
      quantity: 120,
      estimatedUnitPrice: 2.5,
      estimatedTotal: 300,
    });
    // lead time 10 days drives the required-by date
    expect(String(saved.requiredByDate).slice(0, 10)).toBe('2026-12-26');
    expect(saved.purpose).toContain('Fasteners Ltd');
  });

  it('refuses discontinued items and items of another company', async () => {
    await expect(
      service.checkout(C, { items: [{ catalogItemId: old.id, quantity: 1 }] }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.checkout(C, { items: [{ catalogItemId: foreign.id, quantity: 1 }] }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
