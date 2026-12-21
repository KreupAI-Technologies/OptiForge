import { ForbiddenException, NotFoundException } from '@nestjs/common';
import {
  CompanyService,
  assertSystemAdmin,
} from '../../../src/modules/core/services/company.service';
import { TenantContext } from '../../../src/common/tenancy/tenant-context';

const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';
const admin = { companyId: A, userId: 'u', username: 'a', isSystemAdmin: false };
const sys = { companyId: A, userId: 's', username: 'root', isSystemAdmin: true };

function svc() {
  const rows: any[] = [
    { id: A, name: 'Acme', taxId: 'T1', baseCurrency: 'INR' },
    { id: B, name: 'Other', taxId: 'T2', baseCurrency: 'INR' },
  ];
  const repo = {
    findOne: jest.fn(async ({ where }) => rows.find((r) => r.id === where.id) ?? null),
    save: jest.fn(async (r: any) => r),
  };
  return { service: new CompanyService(repo as any), rows };
}

describe('company records are per tenant', () => {
  it('a company admin cannot see or edit another company', async () => {
    const { service } = svc();
    await TenantContext.run(admin, async () => {
      await expect(service.findVisible(B)).rejects.toBeInstanceOf(NotFoundException);
      await expect(service.updateProfile(B, { phone: '1' })).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(() => assertSystemAdmin('list companies')).toThrow(ForbiddenException);
    });
  });

  it('a company admin edits only profile fields of its own company', async () => {
    const { service, rows } = svc();
    await TenantContext.run(admin, async () => {
      await expect(service.updateProfile(A, { baseCurrency: 'USD' })).rejects.toThrow(
        /system administrator/,
      );
      await expect(service.updateProfile(A, { name: ' ' })).rejects.toThrow(/name is required/);
      const saved = await service.updateProfile(A, {
        phone: ' 123 ',
        website: 'acme.test',
        baseCurrency: 'INR',
      });
      expect(saved).toMatchObject({
        phone: '123',
        website: 'https://acme.test',
        baseCurrency: 'INR',
      });
    });
    expect(rows[1].phone).toBeUndefined();
  });

  it('a system admin can change accounting fields of any company', async () => {
    const { service } = svc();
    await TenantContext.run(sys, async () => {
      await expect(service.updateProfile(B, { baseCurrency: 'USD' })).resolves.toMatchObject({
        baseCurrency: 'USD',
      });
      expect(() => assertSystemAdmin('list companies')).not.toThrow();
    });
  });
});
