import 'reflect-metadata';
import { Column, DataSource, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { AuditEvent, AuditSubscriber, installAuditQueryHooks } from '../../src/common/audit';
import { RequestContext } from '../../src/common/logging/request-context';
import { TenantContext } from '../../src/common/tenancy/tenant-context';

@Entity('audit_probe')
class Probe {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', nullable: true }) companyId: string | null;
  @Column({ type: 'varchar' }) name: string;
  @Column({ type: 'int', default: 0 }) qty: number;
  @Column({ type: 'varchar', nullable: true }) password: string | null;
}

/**
 * Every write made for a signed-in user lands in audit_events, in the same
 * transaction, and the table cannot be edited. TENANT_TEST_DATABASE_URL runs it.
 */
const url = process.env.TENANT_TEST_DATABASE_URL;
const describePg = url ? describe : describe.skip;

const COMPANY = '11111111-1111-1111-1111-111111111111';
const asUser = <T>(fn: () => Promise<T>) =>
  RequestContext.run({ correlationId: 'cid-audit' }, () =>
    TenantContext.run({ companyId: COMPANY, userId: 'user-1', isSystemAdmin: false }, fn),
  );

describePg('Audit trail on a real PostgreSQL', () => {
  let ds: DataSource;
  const events = () => ds.getRepository(AuditEvent).find({ order: { occurredAt: 'ASC' } });

  beforeAll(async () => {
    installAuditQueryHooks();
    ds = new DataSource({
      type: 'postgres',
      url,
      entities: [Probe, AuditEvent],
      subscribers: [AuditSubscriber],
      synchronize: true,
      dropSchema: true,
    });
    await ds.initialize();
    await ds.query(`CREATE OR REPLACE FUNCTION audit_events_append_only() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION 'audit_events is append-only (% refused)', TG_OP; END; $$ LANGUAGE plpgsql`);
    await ds.query(`CREATE TRIGGER audit_events_no_change BEFORE UPDATE OR DELETE ON audit_events
      FOR EACH ROW EXECUTE FUNCTION audit_events_append_only()`);
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it('records insert, update (with old and new values) and remove through save/remove', async () => {
    const repo = ds.getRepository(Probe);
    const saved = await asUser(() =>
      repo.save(repo.create({ companyId: COMPANY, name: 'Bolt', qty: 5, password: 'hunter2' })),
    );
    await asUser(async () => {
      const loaded = await repo.findOneByOrFail({ id: saved.id });
      loaded.qty = 7;
      await repo.save(loaded);
    });
    await asUser(async () => repo.remove(await repo.findOneByOrFail({ id: saved.id })));

    const log = await events();
    expect(log.map((e) => e.action)).toEqual(['insert', 'update', 'remove']);
    for (const e of log) {
      expect(e).toMatchObject({
        entityId: saved.id,
        tableName: 'audit_probe',
        userId: 'user-1',
        companyId: COMPANY,
        correlationId: 'cid-audit',
      });
    }
    expect(log[0].changes).toMatchObject({ name: 'Bolt', qty: 5, password: '***' });
    expect(log[1].changes).toEqual({ qty: { from: 5, to: 7 } });
  });

  it('records each row hit by a bulk update or delete, by primary key', async () => {
    await ds.query('ALTER TABLE audit_events DISABLE TRIGGER audit_events_no_change');
    await ds.query('DELETE FROM audit_events');
    await ds.query('ALTER TABLE audit_events ENABLE TRIGGER audit_events_no_change');
    const repo = ds.getRepository(Probe);
    const a = await repo.save(repo.create({ companyId: COMPANY, name: 'A', qty: 1 }));
    const b = await repo.save(repo.create({ companyId: COMPANY, name: 'B', qty: 1 }));
    expect(await events()).toHaveLength(0); // outside a user's request: nothing recorded

    const result = await asUser(() => repo.update({ qty: 1 }, { qty: 2 }));
    expect(result.affected).toBe(2);
    expect(result.raw).toEqual([]); // callers see what they saw before
    await asUser(() => repo.delete({ id: a.id }));

    const log = await events();
    const updates = log.filter((e) => e.action === 'update');
    expect(updates.map((e) => e.entityId).sort()).toEqual([a.id, b.id].sort());
    expect(updates[0].changes).toEqual({ qty: { to: 2 } });
    expect(log.filter((e) => e.action === 'remove').map((e) => e.entityId)).toEqual([a.id]);
  });

  it('rolls the audit back with the change', async () => {
    const before = (await events()).length;
    await expect(
      asUser(() =>
        ds.transaction(async (m) => {
          await m.save(m.create(Probe, { companyId: COMPANY, name: 'Ghost' }));
          throw new Error('abort');
        }),
      ),
    ).rejects.toThrow('abort');
    expect(await events()).toHaveLength(before);
  });

  it('refuses to edit or delete audit history', async () => {
    await expect(ds.query(`UPDATE audit_events SET "userId" = 'someone-else'`)).rejects.toThrow(
      /append-only/,
    );
    await expect(ds.query(`DELETE FROM audit_events`)).rejects.toThrow(/append-only/);
  });
});
