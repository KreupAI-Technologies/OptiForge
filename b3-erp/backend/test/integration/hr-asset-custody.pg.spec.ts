import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { AssetAllocation } from '../../src/modules/hr/entities/asset-allocation.entity';
import { AssetItem } from '../../src/modules/hr/entities/asset-item.entity';
import { AssetReturn } from '../../src/modules/hr/entities/asset-return.entity';
import { AssetCustodyService } from '../../src/modules/hr/assets/asset-custody.service';

/**
 * GAP-23 HR asset custody: allocate an available asset to one employee,
 * return it with an inspected condition (damaged goes to maintenance), repair
 * and retire, with a full allocation history and company isolation.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'hr_asset_custody_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(fn: () => Promise<T>, companyId = A) =>
  TenantContext.run({ companyId, userId: 'it', username: 'it', isSystemAdmin: false }, fn);

describePg('HR asset custody', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let svc: AssetCustodyService;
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
    await ds.query(
      `INSERT INTO core_companies (id, name, "taxId") VALUES ($1, 'Company A', $2), ($3, 'Company B', $4)`,
      [A, A, B, B],
    );
    svc = new AssetCustodyService(
      ds.getRepository(AssetItem),
      ds.getRepository(AssetAllocation),
      ds,
    );
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('allocates, returns, repairs and retires one laptop', async () => {
    const laptop = await as(() =>
      ds.getRepository(AssetItem).save(
        ds.getRepository(AssetItem).create({
          companyId: A,
          assetClass: 'laptop',
          assetTag: 'LT-001',
          brand: 'Dell',
          model: 'Latitude',
          status: 'available',
          condition: 'good',
        }),
      ),
    );

    const out = await as(() =>
      svc.allocate(laptop.id, {
        employeeName: 'Ravi Shah',
        employeeCode: 'E1',
        department: 'Design',
      }),
    );
    expect(out.status).toBe('allocated');
    expect(out.assignedTo).toBe('Ravi Shah');
    await expect(
      as(() => svc.allocate(laptop.id, { employeeName: 'Someone else' })),
    ).rejects.toThrow(/only an available/);
    // An allocated asset must come back before it can be retired.
    await expect(as(() => svc.retire(laptop.id, 'old'))).rejects.toThrow(/return it/);

    await expect(as(() => svc.return(laptop.id, { condition: 'damaged' }))).rejects.toThrow(
      /Describe/,
    );
    const back = await as(() =>
      svc.return(laptop.id, {
        condition: 'damaged',
        remarks: 'Cracked screen',
        damageCharges: 4500,
      }),
    );
    expect(back.item.status).toBe('maintenance');
    expect(back.item.assignedTo).toBeNull();
    expect(back.returnId).toMatch(/^RET-/);
    const ret = await as(() =>
      ds.getRepository(AssetReturn).findOneByOrFail({ returnId: back.returnId }),
    );
    expect([ret.returnedBy, ret.status, Number(ret.damageCharges)]).toEqual([
      'Ravi Shah',
      'damaged',
      4500,
    ]);

    await expect(as(() => svc.allocate(laptop.id, { employeeName: 'Ravi Shah' }))).rejects.toThrow(
      /only an available/,
    );
    const fixed = await as(() => svc.repaired(laptop.id));
    expect([fixed.status, fixed.condition]).toEqual(['available', 'good']);

    await as(() => svc.allocate(laptop.id, { employeeName: 'Neha Rao' }));
    await as(() => svc.return(laptop.id, { condition: 'good' }));
    const hist = await as(() => svc.history(laptop.id));
    expect(hist.map((h) => [h.employeeName, h.status])).toEqual([
      ['Neha Rao', 'returned'],
      ['Ravi Shah', 'returned'],
    ]);
    expect(hist[1].allocationId).toMatch(/^ALLOC-\d{4}-00001$/);

    await expect(as(() => svc.retire(laptop.id, ' '))).rejects.toThrow(/why/);
    expect((await as(() => svc.retire(laptop.id, 'End of life'))).status).toBe('retired');

    await expect(as(() => svc.allocate(laptop.id, { employeeName: 'x' }), B)).rejects.toThrow(
      /not found/,
    );
  });
});
