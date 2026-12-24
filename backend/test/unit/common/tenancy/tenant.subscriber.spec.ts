import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { TenantContext, TenantSubscriber } from '../../../../src/common/tenancy';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

describe('TenantSubscriber', () => {
  const sub = new TenantSubscriber();
  const scoped = {
    metadata: {
      columns: [],
      findColumnWithPropertyName: (p: string) => (p === 'companyId' ? {} : undefined),
    },
  } as any;
  const unscopedEntity = { metadata: { findColumnWithPropertyName: () => undefined } } as any;
  const inCompany = <T>(companyId: string | null, fn: () => T) =>
    TenantContext.run({ companyId, isSystemAdmin: false }, fn);

  describe('afterLoad', () => {
    it('hides rows of another company', () => {
      expect(() => inCompany(A, () => sub.afterLoad({ id: 1, companyId: B }, scoped))).toThrow(
        NotFoundException,
      );
    });

    it('allows own-company rows and shared rows with no company', () => {
      expect(() => inCompany(A, () => sub.afterLoad({ companyId: A }, scoped))).not.toThrow();
      expect(() => inCompany(A, () => sub.afterLoad({ companyId: null }, scoped))).not.toThrow();
    });

    it('ignores entities without a companyId column, unscoped admins and non-request code', () => {
      expect(() =>
        inCompany(A, () => sub.afterLoad({ companyId: B }, unscopedEntity)),
      ).not.toThrow();
      expect(() => inCompany(null, () => sub.afterLoad({ companyId: B }, scoped))).not.toThrow();
      expect(() => sub.afterLoad({ companyId: B }, scoped)).not.toThrow();
    });
  });

  describe('beforeInsert', () => {
    it('stamps new rows with the request company', () => {
      const entity: any = { name: 'x' };
      inCompany(A, () => sub.beforeInsert({ ...scoped, entity }));
      expect(entity.companyId).toBe(A);
    });

    it('refuses to create rows for another company', () => {
      expect(() =>
        inCompany(A, () => sub.beforeInsert({ ...scoped, entity: { companyId: B } })),
      ).toThrow(ForbiddenException);
    });

    it('leaves inserts alone outside a request', () => {
      const entity: any = { companyId: B };
      sub.beforeInsert({ ...scoped, entity });
      expect(entity.companyId).toBe(B);
    });
  });

  describe('beforeUpdate', () => {
    it('refuses to edit another company row or move a row to another company', () => {
      expect(() =>
        inCompany(A, () =>
          sub.beforeUpdate({ ...scoped, databaseEntity: { companyId: B }, entity: {} }),
        ),
      ).toThrow(ForbiddenException);
      expect(() =>
        inCompany(A, () =>
          sub.beforeUpdate({
            ...scoped,
            databaseEntity: { companyId: A },
            entity: { companyId: B },
          }),
        ),
      ).toThrow(ForbiddenException);
    });

    it('allows own-company updates', () => {
      expect(() =>
        inCompany(A, () =>
          sub.beforeUpdate({
            ...scoped,
            databaseEntity: { companyId: A },
            entity: { companyId: A },
          }),
        ),
      ).not.toThrow();
    });
  });
});
