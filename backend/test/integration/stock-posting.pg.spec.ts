import { execSync } from 'child_process';
import { BadRequestException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { StockEntryType } from '../../src/modules/inventory/entities/stock-entry.entity';
import { StockEntryService } from '../../src/modules/inventory/services/stock-entry.service';
import { StockValuationService } from '../../src/modules/inventory/services/stock-valuation.service';
import { PrismaService } from '../../src/modules/prisma/prisma.service';

/**
 * GAP-12: stock posting against a real PostgreSQL. Balances, valuation,
 * the entry lifecycle, and what happens when two requests race. The Prisma
 * schema is pushed into its own schema of TENANT_TEST_DATABASE_URL.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const CO = '0c0c0c0c-0000-4000-8000-00000000000c';
const WH = 'WH-MAIN';
const WH2 = 'WH-SITE';
const as = <T>(fn: () => Promise<T>) =>
  TenantContext.run({ companyId: CO, userId: 'u1', username: 'u1', isSystemAdmin: false }, fn);

describePg('stock posting on a real PostgreSQL', () => {
  let prisma: PrismaService;
  let raw: PrismaClient;
  let svc: StockEntryService;
  let n = 0;

  const entry = (
    type: StockEntryType,
    lines: Array<{ item: string; qty: number; rate?: number; from?: string; to?: string }>,
  ) =>
    as(() =>
      svc.create({
        entryType: type,
        postingDate: '2026-12-16',
        lines: lines.map((l) => ({
          itemId: l.item,
          itemCode: l.item,
          itemName: l.item,
          quantity: l.qty,
          rate: l.rate ?? 0,
          uom: 'pcs',
          fromLocationId: l.from,
          toLocationId: l.to,
        })),
      } as any),
    );
  const submitted = async (...args: Parameters<typeof entry>) => {
    const e = await entry(...args);
    await as(() => svc.submit(e.id));
    return e;
  };
  const balance = async (item: string, wh = WH) => {
    const b = await raw.stockBalance.findFirst({ where: { itemId: item, warehouseId: wh } });
    return (
      b && {
        qty: Number(b.availableQuantity),
        rate: Number(b.valuationRate),
        value: Number(b.stockValue),
      }
    );
  };
  const newItem = () => `ITEM-${++n}`;

  beforeAll(async () => {
    const url = `${baseUrl}${baseUrl!.includes('?') ? '&' : '?'}schema=stock_flow`;
    const admin = new PrismaClient({ datasourceUrl: baseUrl });
    await admin.$executeRawUnsafe('DROP SCHEMA IF EXISTS stock_flow CASCADE');
    await admin.$disconnect();
    execSync('npx prisma db push --skip-generate', {
      env: { ...process.env, DATABASE_URL: url },
      stdio: 'ignore',
    });
    process.env.DATABASE_URL = url;
    prisma = new PrismaService();
    raw = new PrismaClient({ datasourceUrl: url });
    svc = new StockEntryService(
      prisma,
      new StockValuationService(prisma),
      {} as any,
      { logAction() {} } as any,
    );
  }, 180000);

  afterAll(async () => {
    await prisma?.$disconnect();
    await raw?.$disconnect();
    const admin = new PrismaClient({ datasourceUrl: baseUrl });
    await admin.$executeRawUnsafe('DROP SCHEMA IF EXISTS stock_flow CASCADE');
    await admin.$disconnect();
  });

  it('receipts blend the weighted-average rate and issues take stock at that rate', async () => {
    const item = newItem();
    const r1 = await submitted(StockEntryType.MATERIAL_RECEIPT, [
      { item, qty: 10, rate: 100, to: WH },
    ]);
    await as(() => svc.post(r1.id));
    const r2 = await submitted(StockEntryType.MATERIAL_RECEIPT, [
      { item, qty: 10, rate: 200, to: WH },
    ]);
    await as(() => svc.post(r2.id));
    expect(await balance(item)).toEqual({ qty: 20, rate: 150, value: 3000 });

    const i1 = await submitted(StockEntryType.MATERIAL_ISSUE, [{ item, qty: 5, from: WH }]);
    const posted = await as(() => svc.post(i1.id));
    expect(Number(posted.lines[0].rate)).toBe(150);
    // The entry carries the value it moved at the posted rate, not the draft's 0.
    expect(Number(posted.totalValue)).toBe(750);
    expect(await balance(item)).toEqual({ qty: 15, rate: 150, value: 2250 });
  });

  it('refuses an issue larger than the stock and leaves everything as it was', async () => {
    const item = newItem();
    const r = await submitted(StockEntryType.MATERIAL_RECEIPT, [
      { item, qty: 3, rate: 10, to: WH },
    ]);
    await as(() => svc.post(r.id));
    const i = await submitted(StockEntryType.MATERIAL_ISSUE, [{ item, qty: 4, from: WH }]);
    await expect(as(() => svc.post(i.id))).rejects.toBeInstanceOf(BadRequestException);
    expect(await balance(item)).toEqual({ qty: 3, rate: 10, value: 30 });
    expect((await raw.stockEntry.findUnique({ where: { id: i.id } }))!.isPosted).toBe(false);
  });

  it('transfers move quantity and value to the other warehouse', async () => {
    const item = newItem();
    const r = await submitted(StockEntryType.MATERIAL_RECEIPT, [
      { item, qty: 8, rate: 25, to: WH },
    ]);
    await as(() => svc.post(r.id));
    const t = await submitted(StockEntryType.MATERIAL_TRANSFER, [
      { item, qty: 3, from: WH, to: WH2 },
    ]);
    await as(() => svc.post(t.id));
    expect(await balance(item, WH)).toEqual({ qty: 5, rate: 25, value: 125 });
    expect(await balance(item, WH2)).toEqual({ qty: 3, rate: 25, value: 75 });
  });

  it('a repack (kit assembly) receives the output at the value it issued, with no journal', async () => {
    const bolt = newItem();
    const plate = newItem();
    const kit = newItem();
    const r = await submitted(StockEntryType.MATERIAL_RECEIPT, [
      { item: bolt, qty: 40, rate: 2.5, to: WH },
      { item: plate, qty: 10, rate: 30, to: WH },
    ]);
    await as(() => svc.post(r.id));
    const rp = await submitted(StockEntryType.REPACK, [
      { item: bolt, qty: 12, from: WH },
      { item: plate, qty: 3, from: WH },
      { item: kit, qty: 3, to: WH },
    ]);
    await as(() => svc.post(rp.id));
    expect(await balance(bolt)).toEqual({ qty: 28, rate: 2.5, value: 70 });
    expect(await balance(plate)).toEqual({ qty: 7, rate: 30, value: 210 });
    // 12 x 2.5 + 3 x 30 = 120 for 3 kits.
    expect(await balance(kit)).toEqual({ qty: 3, rate: 40, value: 120 });
    expect(await raw.ledgerPostingOutbox.count({ where: { sourceId: rp.id } })).toBe(0);
  });

  it('only posts submitted entries, once, and never cancels or edits a posted one', async () => {
    const item = newItem();
    const draft = await entry(StockEntryType.MATERIAL_RECEIPT, [{ item, qty: 1, rate: 1, to: WH }]);
    await expect(as(() => svc.post(draft.id))).rejects.toThrow(/must be submitted/);
    await as(() => svc.submit(draft.id));
    await expect(as(() => svc.submit(draft.id))).rejects.toThrow(/cannot be submitted/);
    await expect(as(() => svc.update(draft.id, { remarks: 'x' } as any))).rejects.toThrow(
      /Only a draft/,
    );
    await as(() => svc.post(draft.id));
    await expect(as(() => svc.post(draft.id))).rejects.toThrow(/already posted/);
    await expect(as(() => svc.cancel(draft.id))).rejects.toThrow(/cannot be cancelled/);
    await expect(as(() => svc.remove(draft.id))).rejects.toThrow(/Only a draft/);
    expect(await balance(item)).toEqual({ qty: 1, rate: 1, value: 1 });
  });

  it('posts an entry only once when two requests post it at the same time', async () => {
    const item = newItem();
    const r = await submitted(StockEntryType.MATERIAL_RECEIPT, [{ item, qty: 7, rate: 3, to: WH }]);
    const results = await Promise.allSettled([as(() => svc.post(r.id)), as(() => svc.post(r.id))]);
    expect(results.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect(await balance(item)).toEqual({ qty: 7, rate: 3, value: 21 });
    expect(await raw.stockBalance.count({ where: { itemId: item } })).toBe(1);
  });

  it('never oversells when two issues race for the same stock', async () => {
    const item = newItem();
    const r = await submitted(StockEntryType.MATERIAL_RECEIPT, [
      { item, qty: 15, rate: 2, to: WH },
    ]);
    await as(() => svc.post(r.id));
    const a = await submitted(StockEntryType.MATERIAL_ISSUE, [{ item, qty: 10, from: WH }]);
    const b = await submitted(StockEntryType.MATERIAL_ISSUE, [{ item, qty: 10, from: WH }]);
    const results = await Promise.allSettled([as(() => svc.post(a.id)), as(() => svc.post(b.id))]);
    expect(results.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect((await balance(item))!.qty).toBe(5);
  });

  it('creates one balance row when two first receipts arrive together', async () => {
    const item = newItem();
    const a = await submitted(StockEntryType.MATERIAL_RECEIPT, [
      { item, qty: 2, rate: 10, to: WH },
    ]);
    const b = await submitted(StockEntryType.MATERIAL_RECEIPT, [
      { item, qty: 2, rate: 20, to: WH },
    ]);
    await Promise.all([as(() => svc.post(a.id)), as(() => svc.post(b.id))]);
    expect(await raw.stockBalance.count({ where: { itemId: item } })).toBe(1);
    expect(await balance(item)).toEqual({ qty: 4, rate: 15, value: 60 });
  });

  it('gives concurrent entries distinct numbers with the right prefix', async () => {
    const item = newItem();
    const made = await Promise.all(
      Array.from({ length: 5 }, () =>
        entry(StockEntryType.MATERIAL_RECEIPT, [{ item, qty: 1, rate: 1, to: WH }]),
      ),
    );
    const numbers = made.map((e) => e.entryNumber);
    expect(new Set(numbers).size).toBe(5);
    numbers.forEach((x) => expect(x).toMatch(/^MR-\d{4}-\d{6}$/));
  });
});
