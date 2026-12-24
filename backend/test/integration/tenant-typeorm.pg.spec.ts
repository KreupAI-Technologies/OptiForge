import 'reflect-metadata';
import { NotFoundException } from '@nestjs/common';
import { Column, DataSource, Entity, ManyToOne, OneToMany, PrimaryGeneratedColumn } from 'typeorm';
import {
  CompanyCurrencySubscriber,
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

@Entity('tenant_probe_priced')
class Priced {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', nullable: true }) companyId: string | null;
  @Column({ default: 'INR' }) currency: string;
}

@Entity('core_companies')
class Company {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() baseCurrency: string;
}

@Entity('tenant_probe_parent')
class Parent {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', nullable: true }) companyId: string | null;
  @OneToMany(() => Child, (c) => c.parent) children: Child[];
}

@Entity('tenant_probe_child')
class Child {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() label: string;
  @ManyToOne(() => Parent, (p) => p.children) parent: Parent;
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
      entities: [Probe, Unscoped, Parent, Child, Priced, Company],
      subscribers: [TenantSubscriber, CompanyCurrencySubscriber],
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

  it('scopes findOne with relations (a subquery TypeORM builds from a clone)', async () => {
    const parents = ds.getRepository(Parent);
    const mine = await parents.save({ companyId: A });
    const theirs = await parents.save({ companyId: B });
    await ds.getRepository(Child).save([
      { label: 'one', parent: mine },
      { label: 'two', parent: theirs },
    ]);
    const found = await asCompany(A, () =>
      parents.findOne({ where: { id: mine.id }, relations: ['children'] }),
    );
    expect(found?.children.map((c) => c.label)).toEqual(['one']);
    const other = await asCompany(A, () =>
      parents.findOne({ where: { id: theirs.id }, relations: ['children'] }),
    );
    expect(other).toBeNull();
  });

  it('gives a record without a currency the one set on its company', async () => {
    const companies = ds.getRepository(Company);
    const company = await companies.save({ baseCurrency: 'AED' });
    const priced = ds.getRepository(Priced);
    const add = (row: Partial<Priced>) => asCompany(company.id, () => priced.save(row));
    const currencyOf = async (id: string) => (await priced.findOneByOrFail({ id })).currency;

    expect(await currencyOf((await add({})).id)).toBe('AED');
    expect(await currencyOf((await add({ currency: 'USD' })).id)).toBe('USD');

    await companies.save({ ...company, baseCurrency: 'EUR' });
    expect(await currencyOf((await add({})).id)).toBe('EUR');
    // Outside a request the row's own company decides.
    expect(await currencyOf((await priced.save({ companyId: company.id })).id)).toBe('EUR');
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

  it('lets company users read shared rows but not change or delete them', async () => {
    const repo = ds.getRepository(Probe);
    // By criteria: the UPDATE/DELETE simply does not reach the shared row.
    await asCompany(A, () => repo.update({ id: ids.shared }, { name: 'changed' }));
    await asCompany(A, () => repo.delete({ id: ids.shared }));
    expect((await repo.findOneBy({ id: ids.shared }))?.name).toBe('shared');

    // Loaded and saved or removed: refused outright.
    const row = await asCompany(A, () => repo.findOneByOrFail({ id: ids.shared }));
    row.name = 'changed';
    await expect(asCompany(A, () => repo.save(row))).rejects.toThrow('read-only');
    await expect(asCompany(A, () => repo.remove(row))).rejects.toThrow('read-only');

    // Own rows still update and delete normally.
    await asCompany(A, () => repo.update({ id: ids.a }, { name: 'a2' }));
    const own = await asCompany(A, () => repo.findOneByOrFail({ id: ids.a }));
    expect(own.name).toBe('a2');
    await asCompany(A, () => repo.remove(own));
    expect(await repo.findOneBy({ id: ids.a })).toBeNull();
  });

  it('lets a system admin maintain shared rows', async () => {
    const repo = ds.getRepository(Probe);
    await TenantContext.run({ companyId: A, isSystemAdmin: true }, () =>
      repo.update({ id: ids.shared }, { name: 'platform default' }),
    );
    expect((await repo.findOneBy({ id: ids.shared }))?.name).toBe('platform default');
  });
});
