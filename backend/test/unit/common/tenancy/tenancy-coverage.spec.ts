import 'reflect-metadata';
import * as fs from 'fs';
import * as path from 'path';
import { getMetadataArgsStorage } from 'typeorm';

/**
 * Ratchets for company isolation (GAP-12). They don't prove isolation by
 * themselves; they stop new code from quietly going around it:
 *
 * 1. Raw SQL skips both tenant filters (TypeORM and Prisma). Every file that
 *    runs raw SQL is listed here after review; a new one fails until someone
 *    checks it filters by company (or touches no company data) and adds it.
 * 2. A TypeORM table without a companyId column is shared by every company.
 *    Since GAP-32 only platform tables are (tables-without-company.json:
 *    companies, roles and permissions, per-user settings and sessions,
 *    system configuration). Any other new table must have companyId.
 */
const SRC = path.resolve(__dirname, '../../../../src');

const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return /migrations$/.test(p) ? [] : walk(p);
    return e.name.endsWith('.ts') && !e.name.endsWith('.spec.ts') ? [p] : [];
  });
const rel = (p: string) => path.relative(SRC, p).split(path.sep).join('/');

const RAW_SQL = /\.(query|\$queryRaw|\$queryRawUnsafe|\$executeRaw|\$executeRawUnsafe)\s*[<(`]/;

/** Reviewed: what each file's raw SQL does about company isolation. */
const REVIEWED_RAW_SQL: Record<string, string> = {
  'modules/approval-routing/approval-routing.service.ts':
    'reads the columns named in routes/ (constants of the code); every read of records filters on the companyId it is given ($1), except the lookup of whose records the given ids are',
  'common/tenancy/company-currency.ts':
    'reads id and baseCurrency of every company into a lookup; callers only get their own',
  'modules/it-admin/services/compliance-controls.service.ts':
    'reads pg_trigger to confirm the audit_events triggers exist; no company data',
  'modules/it-admin/services/error-tracking.service.ts':
    'upserts platform error groups (it_error_groups has no company); occurrences keep the companyId; read by system admins only',
  'modules/it-admin/services/server-telemetry.service.ts':
    'SELECT 1 round trip only; touches no company data',
  'modules/it-admin/services/system-health.service.ts':
    'database size and pg_stat_activity connection count for system administrators; no company data',
  'modules/it-admin/services/cleanup-task.service.ts':
    "runs the cleanup-checks catalogue; every statement filters on the caller's companyId ($1), sessions via it_users.companyId",
  'modules/it-admin/services/company-export.service.ts':
    "per-company data export: lists tables with a company column, then reads only rows where it equals the caller's companyId ($1)",
  'modules/estimation/services/rate-history.ts':
    "display names of the users in a rate row's audit events (row ownership checked by the caller)",
  'common/jobs/jobs.service.ts':
    'job_outbox relay by queue name (system work) and per-queue counts for system admins',
  'common/numbering/next-sequential-number.ts':
    'advisory lock + MAX of a document number; no rows returned',
  'common/numbering/next-sequential-number-prisma.ts': 'same, for Prisma transactions, per company',
  'common/numbering/document-sequence.ts':
    "document_sequences counters keyed by the caller's companyId; MAX over the target table filtered by it",
  'common/seeding/company-provisioning.service.ts':
    'lists active companies (core_companies is global)',
  'common/persistence/document-store.ts': 'row lock by primary key inside a scoped repository',
  'modules/after-sales-service/services/after-sales-management.service.ts': 'filters by company_id',
  'modules/after-sales-service/services/parts-movement.service.ts': 'document numbering only',
  'modules/collaboration/services/collaboration.service.ts': 'filters by companyId',
  'modules/it-admin/services/webhook-delivery.service.ts':
    'claims due delivery rows by status; each is sent inside its own company context',
  'modules/finance/posting/ledger-outbox.service.ts':
    'claims queue rows by status; each is posted inside its own company context',
  'modules/hr/services/payroll-deductions.sql.ts':
    "reserves and settles loan EMIs, advance instalments and bonuses by id inside the payroll transaction, filtered by the caller's companyId",
  'modules/inventory/outbox/stock-movement-outbox.service.ts':
    'claims queue rows by status; each is applied inside its own company context',
  'modules/inventory/services/stock-balance.service.ts':
    "row locks by item, warehouse and the caller's companyId",
  'modules/inventory/services/stock-entry.service.ts':
    "row and advisory locks by item, warehouse and the caller's companyId",
  'modules/logistics/services/consolidation.service.ts': 'document numbering only',
  'modules/portal/services/portal-document.service.ts': 'filters by companyId',
  'modules/reports/services/report-live.service.ts':
    "read-only report aggregates, every query filters on the caller's companyId ($1)",
  'modules/production/services/demand-plan.service.ts': "filters by the caller's item ids",
  'modules/production/services/work-order.service.ts':
    "advisory lock keyed by the caller's companyId and sales order; no rows returned",
  'modules/production/services/simulation-scenario.service.ts':
    "filters work_orders by the caller's companyId",
};

describe('company isolation ratchets', () => {
  it('only reviewed files run raw SQL', () => {
    const found = walk(SRC)
      .filter((f) => RAW_SQL.test(fs.readFileSync(f, 'utf8')))
      .map(rel)
      .sort();
    const unreviewed = found.filter((f) => !(f in REVIEWED_RAW_SQL));
    const stale = Object.keys(REVIEWED_RAW_SQL).filter((f) => !found.includes(f));
    expect({ unreviewed, stale }).toEqual({ unreviewed: [], stale: [] });
  });

  it('no new TypeORM table without a companyId column', () => {
    for (const f of walk(SRC).filter((x) => x.endsWith('.entity.ts'))) {
      require(f);
    }
    const storage = getMetadataArgsStorage();
    const hasCompany = (target: Function) => {
      for (let t: any = target; t && t !== Function.prototype; t = Object.getPrototypeOf(t)) {
        if (storage.columns.some((c) => c.target === t && c.propertyName === 'companyId'))
          return true;
      }
      return false;
    };
    const missing = [
      ...new Set(
        storage.tables
          .filter(
            (t) =>
              t.type === 'regular' &&
              typeof t.target === 'function' &&
              !hasCompany(t.target as Function),
          )
          .map((t) => t.name ?? (t.target as Function).name),
      ),
    ].sort();
    const known: string[] = JSON.parse(
      fs.readFileSync(path.join(__dirname, 'tables-without-company.json'), 'utf8'),
    );
    expect({
      newTablesWithoutCompany: missing.filter((t) => !known.includes(t)),
      nowHaveCompanyRemoveFromList: known.filter((t) => !missing.includes(t)),
    }).toEqual({ newTablesWithoutCompany: [], nowHaveCompanyRemoveFromList: [] });
  });
});
