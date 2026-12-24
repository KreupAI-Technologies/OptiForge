import {
  companyCurrency,
  CompanyCurrencyLoader,
  rememberCompanyCurrency,
  TenantContext,
} from '../../../../src/common/tenancy';
import { scopeArgs } from '../../../../src/common/tenancy/prisma-tenant-scope';

const EURO = '33333333-3333-4333-8333-333333333333';
const inCompany = <T>(companyId: string, fn: () => T) =>
  TenantContext.run({ companyId, isSystemAdmin: false }, fn);

describe('company currency', () => {
  beforeEach(() => rememberCompanyCurrency(EURO, 'eur'));

  it('is the base currency of the company the request acts for', () => {
    expect(inCompany(EURO, () => companyCurrency())).toBe('EUR');
    expect(companyCurrency(EURO)).toBe('EUR');
  });

  it('is read from the Company master at start', async () => {
    const dataSource = { query: jest.fn().mockResolvedValue([{ id: 'gulf', currency: 'AED' }]) };
    const loader = new CompanyCurrencyLoader(dataSource as any);
    await loader.onModuleInit();
    loader.onApplicationShutdown();
    expect(companyCurrency('gulf')).toBe('AED');
  });

  it('fills an empty currency on records Prisma creates, and keeps a chosen one', () => {
    const created = (data: object) =>
      inCompany(EURO, () => scopeArgs('SalesOrder', 'create', { data })).data;
    expect(created({}).currency).toBe('EUR');
    expect(created({ currency: 'USD' }).currency).toBe('USD');
  });
});
