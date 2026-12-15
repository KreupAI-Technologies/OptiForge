import 'reflect-metadata';
import { NotFoundException } from '@nestjs/common';
import { Column, DataSource, Entity, PrimaryGeneratedColumn } from 'typeorm';
import {
  installTenantQueryFilter,
  TenantContext,
  TenantSubscriber,
} from '../../src/common/tenancy';

/**
 * Runs the tenant subscriber and query filter against a real PostgreSQL.
 * Set TENANT_TEST_DATABASE_URL (e.g. postgres://postgres:postgres@localhost:5432/tenant_test)
 * to run it; it is skipped otherwise.
 */
const url = process.env.TENANT_TEST_DATABASE_URL;
const describePg = url ? describe : describe.skip;

@Entity('tenant_probe')
class Probe {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() name: string;
  @Column({ type: 'varchar', nullable: true }) companyId: string | null;
}

@Entity('tenant_probe_unscoped')
class Unscoped {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() name: string;
}

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const asCompany = <T>(companyId: string | null, fn: () => Promise<T>) =>
  TenantContext.run({ companyId, isSystemAdmin: companyId === null }, fn);

describePg('tenant isolation on a real PostgreSQL', () => {
  let ds: DataSource;
  let ids: Record<string, string>;

  beforeAll(async () => {
    installTenantQueryFilter();
    ds = new DataSource({
      type: 'postgres',
      url,
      entities: [Probe, Unscoped],
      subscribers: [TenantSubscriber],
      synchronize: true,
      dropSchema: true,
    });
    await ds.initialize();
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  beforeEach(async () => {
    const repo = ds.getRepository(Probe);
    await repo.clear();
    const a = await repo.save({ name: 'a-row', companyId: A });
    const b = await repo.save({ name: 'b-row', companyId: B });
    const shared = await repo.save({ name: 'shared', companyId: null });
    ids = { a: a.id, b: b.id, shared: shared.id };
  });

  it('registers the subscriber with the DataSource', () => {
    expect(ds.subscribers.some((s) => s instanceof TenantSubscriber)).toBe(true);
  });

  it('lists only own and shared rows instead of failing the whole list', async () => {
    const rows = await asCompany(A, () => ds.getRepository(Probe).find({ order: { name: 'ASC' } }));
    expect(rows.map((r) => r.name)).toEqual(['a-row', 'shared']);
    const count = await asCompany(A, () => ds.getRepository(Probe).count());
    expect(count).toBe(2);
  });

  it('keeps OR conditions in the caller where-clause inside the company', async () => {
    const rows = await asCompany(A, () =>
      ds
        .getRepository(Probe)
        .createQueryBuilder('p')
        .where('p.name = :x OR p.name = :y', { x: 'a-row', y: 'b-row' })
        .getMany(),
    );
    expect(rows.map((r) => r.name)).toEqual(['a-row']);
  });

  it('returns null for another company row looked up by id', async () => {
    const row = await asCompany(A, () => ds.getRepository(Probe).findOne({ where: { id: ids.b } }));
    expect(row).toBeNull();
  });

  it('does not update or delete another company rows by criteria', async () => {
    await asCompany(A, () => ds.getRepository(Probe).update({ id: ids.b }, { name: 'hacked' }));
    await asCompany(A, () => ds.getRepository(Probe).delete({ id: ids.b }));
    const b = await ds.getRepository(Probe).findOne({ where: { id: ids.b } });
    expect(b?.name).toBe('b-row');
  });

  it('stamps the company on insert and refuses another company', async () => {
    const saved = await asCompany(A, () => ds.getRepository(Probe).save({ name: 'new' }));
    expect(saved.companyId).toBe(A);
    await expect(
      asCompany(A, () => ds.getRepository(Probe).save({ name: 'x', companyId: B })),
    ).rejects.toThrow('another company');
  });

  it('still throws if a foreign row reaches afterLoad by bypassing the filter', async () => {
    const raw = await ds.query('SELECT * FROM tenant_probe WHERE id = $1', [ids.b]);
    await expect(
      asCompany(A, async () =>
        new TenantSubscriber().afterLoad(raw[0], { metadata: ds.getMetadata(Probe) } as any),
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('leaves entities without companyId and unscoped callers alone', async () => {
    await ds.getRepository(Unscoped).save({ name: 'u' });
    expect(await asCompany(A, () => ds.getRepository(Unscoped).count())).toBe(1);
    expect(await asCompany(null, () => ds.getRepository(Probe).count())).toBe(3);
    expect(await ds.getRepository(Probe).count()).toBe(3);
  });
});
