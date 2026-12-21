import { BadRequestException } from '@nestjs/common';
import { TenantContext } from '../../../src/common/tenancy/tenant-context';
import {
  CLEANUP_CHECKS,
  countSql,
  deleteSql,
  duplicatesSql,
  formatBytes,
  PurgeCheck,
  ReviewCheck,
} from '../../../src/modules/it-admin/services/cleanup-checks';
import { CleanupTaskService } from '../../../src/modules/it-admin/services/cleanup-task.service';

describe('cleanup checks', () => {
  it('every statement is scoped to the company parameter', () => {
    for (const c of CLEANUP_CHECKS) {
      const sql = c.kind === 'purge' ? [countSql(c), deleteSql(c)] : [duplicatesSql(c)];
      for (const s of sql) expect(s).toMatch(/"companyId" = \$1/);
    }
  });

  it('duplicate SQL unions one group query per match field', () => {
    const c = CLEANUP_CHECKS.find((x) => x.kind === 'review') as ReviewCheck;
    const sql = duplicatesSql(c);
    expect(sql.split('UNION ALL')).toHaveLength(c.matches.length);
    expect(sql).toContain('HAVING count(*) > 1');
  });

  it('formats sizes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(5 * 1024 * 1024 * 1024)).toBe('5.0 GB');
  });
});

describe('CleanupTaskService', () => {
  const purge = CLEANUP_CHECKS.find((c) => c.kind === 'purge') as PurgeCheck;
  const review = CLEANUP_CHECKS.find((c) => c.kind === 'review') as ReviewCheck;
  let rows: any[];
  const saved: any[] = [];
  const repo = {
    find: async () => rows,
    findOne: async ({ where }: any) =>
      rows.find((r) => r.id === where.id && r.companyId === where.companyId) ?? null,
    create: (x: any) => ({ ...x }),
    save: async (x: any) => {
      const list = Array.isArray(x) ? x : [x];
      list.forEach((r: any, i: number) => {
        if (!r.id) {
          r.id = `new-${rows.length + i}`;
          rows.push(r);
        }
      });
      return x;
    },
    remove: async (x: any[]) => {
      rows = rows.filter((r) => !x.includes(r));
    },
  };
  const history = { create: (x: any) => x, save: async (x: any) => saved.push(x) };
  const queries: Array<[string, unknown[]]> = [];
  const db = {
    query: async (sql: string, params: unknown[]) => {
      queries.push([sql, params]);
      if (sql.startsWith('SELECT count')) return [{ n: 3, bytes: 4096 }];
      if (sql.startsWith('DELETE')) return [[], 3];
      return [
        {
          match: 'name',
          value: 'acme',
          records: [
            { id: 'a', code: 'C1', name: 'Acme' },
            { id: 'b', code: 'C2', name: 'ACME' },
          ],
        },
        {
          match: 'email',
          value: 'x@y',
          records: [
            { id: 'a', code: 'C1', name: 'Acme' },
            { id: 'c', code: 'C3', name: 'Acme Ltd' },
          ],
        },
      ];
    },
  };
  const svc = new CleanupTaskService(repo as any, history as any, db as any);
  const asCompany = <T>(fn: () => Promise<T>) =>
    TenantContext.run({ companyId: 'co-1' } as any, fn);

  beforeEach(() => {
    rows = [{ id: 'old', companyId: 'co-1', name: 'Old Application Logs', enabled: true }];
    saved.length = 0;
    queries.length = 0;
  });

  it('refuses without a company', async () => {
    await expect(svc.findAll()).rejects.toBeInstanceOf(BadRequestException);
  });

  it('replaces retired tasks with the catalogue and measures each', async () => {
    const list = await asCompany(() => svc.findAll());
    expect(list.map((t) => t.name)).toEqual(CLEANUP_CHECKS.map((c) => c.name));
    expect(rows.some((r) => r.name === 'Old Application Logs')).toBe(false);
    const p = list.find((t) => t.name === purge.name)!;
    expect(p).toMatchObject({
      action: 'purge',
      recordCount: 3,
      estimatedSpace: '4.0 KB',
      enabled: true,
    });
    const r = list.find((t) => t.name === review.name)!;
    expect(r).toMatchObject({ action: 'review', recordCount: 3, enabled: false });
    expect(queries.every(([, params]) => params[0] === 'co-1')).toBe(true);
  });

  it('run deletes purge rows and records history; review tasks cannot run', async () => {
    await asCompany(() => svc.findAll());
    const p = rows.find((r) => r.name === purge.name);
    const out = await asCompany(() => svc.run(p.id));
    expect(out.recordsAffected).toBe(3);
    expect(queries.some(([s]) => s.startsWith('DELETE FROM notifications'))).toBe(true);
    expect(saved[0]).toMatchObject({
      type: 'cleanup',
      status: 'completed',
      size: '3 rows, ~4.0 KB',
    });
    const r = rows.find((x) => x.name === review.name);
    await expect(asCompany(() => svc.run(r.id))).rejects.toBeInstanceOf(BadRequestException);
    const rep = await asCompany(() => svc.report(r.id));
    expect(rep.groups).toHaveLength(2);
  });

  it('another company cannot reach the task', async () => {
    await asCompany(() => svc.findAll());
    const p = rows.find((r) => r.name === purge.name);
    await expect(
      TenantContext.run({ companyId: 'co-2' } as any, () => svc.run(p.id)),
    ).rejects.toThrow(/not found/);
  });
});
