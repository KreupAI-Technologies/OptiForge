import {
  CompanyExportService,
  redactRow,
} from '../../../src/modules/it-admin/services/company-export.service';
import { TenantContext } from '../../../src/common/tenancy/tenant-context';

describe('company export', () => {
  it('masks credential columns and keeps the rest', () => {
    expect(
      redactRow({
        id: 1,
        username: 'a',
        passwordHash: 'x',
        mfaSecret: 's',
        apiKey: null,
        name: 'n',
      }),
    ).toEqual({
      id: 1,
      username: 'a',
      passwordHash: '***',
      mfaSecret: '***',
      apiKey: null,
      name: 'n',
    });
  });

  it('reads only the signed-in company, page by page', async () => {
    const calls: Array<{ sql: string; params?: unknown[] }> = [];
    const ds = {
      query: jest.fn(async (sql: string, params?: unknown[]) => {
        calls.push({ sql, params });
        if (sql.includes('information_schema')) {
          return [
            { table_name: 'orders', column_name: 'companyId' },
            { table_name: 'orders', column_name: 'id' },
            { table_name: 'legacy', column_name: 'company_id' },
            { table_name: 'global_codes', column_name: 'id' },
          ];
        }
        if (sql.includes('"orders"'))
          return params?.[1] === '' ? [{ id: 'o1', companyId: 'c1', token: 't' }] : [];
        return [];
      }),
    };
    const svc = new CompanyExportService(ds as any);
    const lines: string[] = [];
    await TenantContext.run(
      { companyId: 'c1', userId: 'u', username: 'u', isSystemAdmin: false } as any,
      async () => {
        for await (const l of svc.lines()) lines.push(l);
      },
    );
    expect(JSON.parse(lines[0]).tables.sort()).toEqual(['legacy', 'orders']);
    expect(JSON.parse(lines[1])).toEqual({
      table: 'orders',
      row: { id: 'o1', companyId: 'c1', token: '***' },
    });
    const reads = calls.filter((c) => !c.sql.includes('information_schema'));
    expect(reads.every((c) => c.params?.[0] === 'c1')).toBe(true);
    expect(reads.some((c) => c.sql.includes('"global_codes"'))).toBe(false);
  });

  it('refuses without a company', async () => {
    const svc = new CompanyExportService({ query: jest.fn() } as any);
    await expect(svc.lines().next()).rejects.toThrow('Choose a company');
  });

  it('writes one table as CSV with masked secrets and formula-safe cells', async () => {
    const ds = {
      query: jest.fn(async (sql: string, params?: unknown[]) => {
        if (sql.includes('information_schema.columns c')) {
          return [
            { table_name: 'users', column_name: 'companyId' },
            { table_name: 'users', column_name: 'id' },
          ];
        }
        if (sql.includes('ordinal_position')) {
          return [
            { column_name: 'id' },
            { column_name: 'name' },
            { column_name: 'passwordHash' },
            { column_name: 'companyId' },
          ];
        }
        if (sql.includes('"users"') && params?.[1] === '') {
          return [{ id: 'u1', name: '=cmd()', passwordHash: 'h', companyId: 'c1' }];
        }
        return [];
      }),
    };
    const svc = new CompanyExportService(ds as any);
    const out: string[] = [];
    await TenantContext.run(
      { companyId: 'c1', userId: 'u', username: 'u', isSystemAdmin: false } as any,
      async () => {
        for await (const l of svc.csv('users')) out.push(l);
        await expect(svc.csv('nope').next()).rejects.toThrow('No company data table');
      },
    );
    expect(out.join('')).toBe("id,name,passwordHash,companyId\r\nu1,'=cmd(),***,c1\r\n");
  });
});
