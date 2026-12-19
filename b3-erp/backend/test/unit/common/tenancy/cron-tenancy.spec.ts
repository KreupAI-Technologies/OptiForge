import * as fs from 'fs';
import * as path from 'path';

/**
 * A @Cron method runs outside any request, so it has no company: its TypeORM
 * queries see every company and the Bull jobs it queues carry none. Scheduled
 * work that reads or totals company data must run each company's share inside
 * runAsCompany() / TenantContext.run(). A file whose crons only touch rows one
 * at a time (each row updated in place, nothing aggregated or sent out) can be
 * listed below after review instead.
 */
const SRC = path.resolve(__dirname, '../../../../src');

const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return /migrations$/.test(p) ? [] : walk(p);
    return e.name.endsWith('.ts') && !e.name.endsWith('.spec.ts') ? [p] : [];
  });
const rel = (p: string) => path.relative(SRC, p).split(path.sep).join('/');

/** Reviewed: crons that work row by row and never mix companies. */
const ROW_BY_ROW: Record<string, string> = {
  'modules/procurement/services/contract.service.ts':
    'marks each past-end active contract expired in place',
  'modules/inventory/services/inventory-analytics.service.ts':
    'recomputes ageing flags on each stock balance row in place',
};

it('every @Cron runs as a company (or is a reviewed row-by-row sweep)', () => {
  const offenders = walk(SRC)
    .filter((f) => /@Cron\(/.test(fs.readFileSync(f, 'utf8')))
    .filter((f) => {
      const src = fs.readFileSync(f, 'utf8');
      return !/runAsCompany\(|TenantContext\.run\(/.test(src) && !ROW_BY_ROW[rel(f)];
    })
    .map(rel);
  expect(offenders).toEqual([]);
});

it('the reviewed list has no stale entries', () => {
  const stale = Object.keys(ROW_BY_ROW).filter((f) => {
    const p = path.join(SRC, f);
    return !fs.existsSync(p) || !/@Cron\(/.test(fs.readFileSync(p, 'utf8'));
  });
  expect(stale).toEqual([]);
});
