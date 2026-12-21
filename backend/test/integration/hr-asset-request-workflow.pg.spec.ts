import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { AssetAllocation } from '../../src/modules/hr/entities/asset-allocation.entity';
import { AssetItem } from '../../src/modules/hr/entities/asset-item.entity';
import { AssetReturn } from '../../src/modules/hr/entities/asset-return.entity';
import { AssetCustodyService } from '../../src/modules/hr/assets/asset-custody.service';
import { AssetRequest } from '../../src/modules/hr/entities/asset-request.entity';
import { AssetRequestWorkflowService } from '../../src/modules/hr/assets/asset-request-workflow.service';

/**
 * GAP-23 HR asset requests: raise, approve or reject with a reason, hand over
 * tagged assets through custody until the requested quantity is met; company
 * isolation.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'hr_asset_request_wf_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(fn: () => Promise<T>, companyId = A) =>
  TenantContext.run({ companyId, userId: 'it', username: 'it', isSystemAdmin: false }, fn);

describePg('HR asset request workflow', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let svc: AssetRequestWorkflowService;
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
    const custody = new AssetCustodyService(
      ds.getRepository(AssetItem),
      ds.getRepository(AssetAllocation),
      ds,
    );
    svc = new AssetRequestWorkflowService(
      ds.getRepository(AssetRequest),
      ds.getRepository(AssetAllocation),
      custody,
    );
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('approves a request and hands over two laptops', async () => {
    const items = ds.getRepository(AssetItem);
    const mk = (tag: string, extra: Partial<AssetItem> = {}) =>
      as(() =>
        items.save(
          items.create({
            companyId: A,
            assetClass: 'laptop',
            assetTag: tag,
            brand: 'Dell',
            model: 'Latitude',
            status: 'available',
            condition: 'good',
            ...extra,
          }),
        ),
      );
    const l1 = await mk('LT-1');
    const l2 = await mk('LT-2');
    const broken = await mk('LT-3', { condition: 'damaged' });

    const req = await as(() =>
      svc.create({
        requester: 'Ravi Shah',
        employeeCode: 'E1',
        department: 'Design',
        assetCategory: 'laptop',
        quantity: 2,
        purpose: 'New hires',
      }),
    );
    expect(req.requestId).toMatch(/^AR-\d{4}-\d{5}$/);
    expect(req.status).toBe('pending');
    await expect(as(() => svc.fulfil(req.id, { assetItemId: l1.id }))).rejects.toThrow(
      /approve it/,
    );
    await expect(as(() => svc.approve(req.id), B)).rejects.toThrow(/not found/);
    expect((await as(() => svc.approve(req.id))).status).toBe('approved');
    await expect(as(() => svc.approve(req.id))).rejects.toThrow(/only a pending/);

    await expect(as(() => svc.fulfil(req.id, { assetItemId: broken.id }))).rejects.toThrow(
      /damaged/,
    );
    const first = await as(() => svc.fulfil(req.id, { assetItemId: l1.id }));
    expect([first.handedOver, first.request.status]).toEqual([1, 'approved']);
    await expect(as(() => svc.fulfil(req.id, { assetItemId: l1.id }))).rejects.toThrow(
      /only an available/,
    );
    const second = await as(() => svc.fulfil(req.id, { assetItemId: l2.id }));
    expect([second.handedOver, second.request.status]).toEqual([2, 'fulfilled']);
    expect((await as(() => items.findOneByOrFail({ id: l2.id }))).assignedTo).toBe('Ravi Shah');
    expect((await as(() => svc.allocated(req.id))).map((a) => a.assetTag)).toEqual([
      'LT-1',
      'LT-2',
    ]);
    await expect(as(() => svc.reject(req.id, 'late'))).rejects.toThrow(/fulfilled/);
  });

  it('rejects with a reason', async () => {
    const req = await as(() =>
      svc.create({ requester: 'Neha', assetCategory: 'monitor', purpose: 'Second screen' }),
    );
    await expect(as(() => svc.reject(req.id, ' '))).rejects.toThrow(/why/);
    const r = await as(() => svc.reject(req.id, 'Budget freeze'));
    expect([r.status, r.remarks, r.approver]).toEqual(['rejected', 'Budget freeze', 'it']);
  });
});
