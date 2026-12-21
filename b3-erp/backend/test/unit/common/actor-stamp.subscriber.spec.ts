import { ActorStampSubscriber } from '../../../src/common/audit/actor-stamp.subscriber';
import { TenantContext } from '../../../src/common/tenancy/tenant-context';

const U = '11111111-2222-4333-8444-555555555555';
const meta = (types: Record<string, unknown>) =>
  ({
    findColumnWithPropertyName: (p: string) => (p in types ? { type: types[p] } : undefined),
  }) as any;
const run = <T>(fn: () => T, userId: string | null = U) =>
  TenantContext.run({ companyId: 'c1', userId: userId ?? undefined, username: 'alice' } as any, fn);

describe('ActorStampSubscriber', () => {
  const sub = new ActorStampSubscriber();

  it('fills a missing createdBy from the signed-in user', () => {
    const entity: any = {};
    run(() => sub.beforeInsert({ entity, metadata: meta({ createdBy: 'uuid' }) } as any));
    expect(entity.createdBy).toBe(U);
  });

  it('keeps a createdBy the service set, and skips tables without the column', () => {
    const entity: any = { createdBy: 'someone' };
    run(() => sub.beforeInsert({ entity, metadata: meta({ createdBy: 'varchar' }) } as any));
    expect(entity.createdBy).toBe('someone');
    const other: any = {};
    run(() => sub.beforeInsert({ entity: other, metadata: meta({}) } as any));
    expect(other).toEqual({});
  });

  it('does nothing without a request user, and never puts a non-uuid into a uuid column', () => {
    const entity: any = {};
    run(() => sub.beforeInsert({ entity, metadata: meta({ createdBy: 'uuid' }) } as any), null);
    expect(entity.createdBy).toBeUndefined();
    const e2: any = {};
    run(
      () => sub.beforeInsert({ entity: e2, metadata: meta({ createdBy: 'uuid' }) } as any),
      'admin',
    );
    expect(e2.createdBy).toBeUndefined();
  });

  it('stamps updatedBy on update', () => {
    const entity: any = { updatedBy: 'x' };
    run(() => sub.beforeUpdate({ entity, metadata: meta({ updatedBy: String }) } as any));
    expect(entity.updatedBy).toBe(U);
  });
});
