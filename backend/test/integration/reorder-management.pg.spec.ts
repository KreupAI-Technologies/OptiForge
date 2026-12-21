import 'reflect-metadata';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { Item, ItemStatus, ItemType } from '../../src/modules/core/entities/item.entity';
import { StockBalance } from '../../src/modules/inventory/entities/stock-balance.entity';
import {
  StockEntry,
  StockEntryLine,
  StockEntryStatus,
  StockEntryType,
} from '../../src/modules/inventory/entities/stock-entry.entity';
import { ReorderManagementService } from '../../src/modules/inventory/services/reorder-management.service';
import {
  PRStatus,
  PurchaseRequisition,
} from '../../src/modules/procurement/entities/purchase-requisition.entity';

/**
 * Reorder suggestions from the item master, stock balances and issue
 * history (they used to come from eight invented items).
 * Set TENANT_TEST_DATABASE_URL to run it.
 */
const url = process.env.TENANT_TEST_DATABASE_URL;
const describePg = url ? describe : describe.skip;

describePg('ReorderManagementService on a real PostgreSQL', () => {
  let ds: DataSource;
  let service: ReorderManagementService;
  const ids: Record<string, string> = {};
  let entryNo = 0;

  const item = async (code: string, p: Partial<Item>) => {
    const saved = await ds.getRepository(Item).save({
      itemCode: code,
      itemName: `Item ${code}`,
      itemType: ItemType.RAW_MATERIAL,
      status: ItemStatus.ACTIVE,
      maintainStock: true,
      category: 'Steel',
      baseUOM: 'Nos',
      ...p,
    } as any);
    ids[code] = saved.id;
    return saved;
  };
  const stock = (code: string, available: number, reserved = 0) =>
    ds.getRepository(StockBalance).save({
      itemId: ids[code],
      itemCode: code,
      itemName: code,
      warehouseId: 'w1',
      warehouseName: 'Main',
      uom: 'Nos',
      availableQuantity: available,
      reservedQuantity: reserved,
    } as any);
  const issue = async (
    code: string,
    qty: number,
    daysAgo: number,
    status = StockEntryStatus.POSTED,
  ) => {
    entryNo++;
    const d = new Date(Date.now() - daysAgo * 86_400_000);
    const e = await ds.getRepository(StockEntry).save({
      entryNumber: `SE-${entryNo}`,
      entryType: StockEntryType.MATERIAL_ISSUE,
      movementDirection: 'Out',
      postingDate: d.toISOString().substring(0, 10),
      postingTime: d,
      status,
    } as any);
    await ds.getRepository(StockEntryLine).save({
      stockEntryId: e.id,
      lineNumber: 1,
      itemId: ids[code],
      itemCode: code,
      itemName: code,
      quantity: qty,
      uom: 'Nos',
    } as any);
  };

  beforeAll(async () => {
    ds = new DataSource({
      type: 'postgres',
      url,
      entities: [Item, StockBalance, StockEntry, StockEntryLine, PurchaseRequisition],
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
    service = new ReorderManagementService(ds, {
      get: (_k: string, d?: unknown) => d,
    } as unknown as ConfigService);

    // LOW: below reorder level, has a max level -> min/max.
    await item('LOW', {
      reorderLevel: 100,
      maximumStock: 500,
      safetyStock: 20,
      leadTimeDays: 10,
      averageCost: 50,
    } as any);
    await stock('LOW', 60, 20); // available after reservations: 40
    // EOQ: below reorder level, no max, with demand history -> EOQ.
    await item('EOQ', {
      reorderLevel: 50,
      leadTimeDays: 7,
      averageCost: 10,
      minimumOrderQuantity: 10,
    } as any);
    await stock('EOQ', 30);
    for (let m = 0; m < 12; m++) {
      await issue('EOQ', 100 + (m % 2) * 20, 15 + m * 30);
    }
    await issue('EOQ', 9999, 20, StockEntryStatus.DRAFT); // drafts don't count
    // OK: above reorder level.
    await item('OK', { reorderLevel: 10, averageCost: 5 } as any);
    await stock('OK', 500);
    // Not stock-managed and inactive items are ignored.
    await item('SERVICE', { reorderLevel: 10, maintainStock: false } as any);
    await item('OLD', { reorderLevel: 10, status: ItemStatus.INACTIVE } as any);
    // RARE: issued once in the year -> highly intermittent, not "steady".
    await item('RARE', { reorderLevel: 1, averageCost: 5 } as any);
    await stock('RARE', 500);
    await issue('RARE', 120, 40);
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it('suggests only real items at or below their reorder level', async () => {
    const s = await service.generateReorderSuggestions();
    expect(s.map((x) => x.itemCode).sort()).toEqual(['EOQ', 'LOW']);
    const low = s.find((x) => x.itemCode === 'LOW')!;
    expect(low.id).toBe(ids.LOW);
    expect(low.currentStock).toBe(40);
    expect(low.suggestedQuantity).toBe(460); // up to max 500
    expect(low.priority).toBe('high'); // 40/100
    expect(low.totalCost).toBe(23000);
  });

  it('uses 12 months of posted issues for EOQ', async () => {
    const eoq = await service.calculateEOQ(ids.EOQ);
    expect(eoq.annualDemand).toBe(1320);
    // sqrt(2 * 1320 * 1000 / (10 * 20%)) = 1148.9 -> 1149
    expect(eoq.eoq).toBe(1149);
    const s = (await service.generateReorderSuggestions()).find((x) => x.itemCode === 'EOQ')!;
    expect(s.suggestedQuantity).toBe(1149);
  });

  it('reports real stock analysis with measured variability', async () => {
    const a = await service.getStockAnalysis();
    const eoq = a.find((x) => x.itemCode === 'EOQ')!;
    expect(eoq.demandVariability).toBeGreaterThan(0);
    expect(eoq.demandVariability).toBeLessThan(0.5);
    expect(a.find((x) => x.itemCode === 'LOW')!.demandVariability).toBeNull();
    // Mean 10/month over 12 months, one month of 120: CV = sqrt(11) ~ 3.32.
    expect(a.find((x) => x.itemCode === 'RARE')!.demandVariability).toBeCloseTo(3.32, 1);
  });

  it('creates a real draft purchase requisition with the approved quantity', async () => {
    const approved = await service.approveSuggestion(ids.LOW, 'alice', 300);
    expect(approved.status).toBe('approved');
    const prId = await service.createPurchaseRequisition(
      ids.LOW,
      { id: 'u1', username: 'alice' },
      300,
    );
    const pr = await ds.getRepository(PurchaseRequisition).findOneByOrFail({ id: prId });
    expect(pr.status).toBe(PRStatus.DRAFT);
    expect(pr.prNumber).toMatch(/^PR-\d{6}-00001$/);
    expect(pr.requesterId).toBe('u1');
    expect(pr.items[0]).toMatchObject({ itemId: ids.LOW, quantity: 300 });

    // A retry (lost response, double click) returns the same open requisition.
    const [again, concurrent] = await Promise.all([
      service.createPurchaseRequisition(ids.LOW, { id: 'u1' }, 300),
      service.createPurchaseRequisition(ids.LOW, { id: 'u1' }, 300),
    ]);
    expect(again).toBe(prId);
    expect(concurrent).toBe(prId);

    const second = await service.createPurchaseRequisition(ids.EOQ, { id: 'u1' });
    expect(
      (await ds.getRepository(PurchaseRequisition).findOneByOrFail({ id: second })).prNumber,
    ).toMatch(/-00002$/);
    await expect(service.approveSuggestion(ids.LOW, 'alice', -1)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('writes reorder parameters to the item master', async () => {
    const updated = await service.updateReorderParameters(ids.OK, {
      reorderPoint: 600,
      safetyStock: 50,
    });
    expect(updated.reorderPoint).toBe(600);
    expect(updated.safetyStock).toBe(50);
    expect((await service.generateReorderSuggestions()).map((x) => x.itemCode)).toContain('OK');
    await expect(
      service.updateReorderParameters(ids.OK, { reorderPoint: -5 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('says when there is not enough history to optimise, and 404s unknown items', async () => {
    const r = await service.optimizeReorderParameters(ids.LOW);
    expect(r.suggested).toBeNull();
    expect((await service.optimizeReorderParameters(ids.EOQ)).suggested).not.toBeNull();
    await expect(service.calculateEOQ(ids.SERVICE)).rejects.toBeInstanceOf(NotFoundException);
  });
});
