import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { SENSITIVE } from '../../../common/audit/audit-recorder';
import { TenantContext } from '../../../common/tenancy/tenant-context';

export interface ExportTable {
  table: string;
  companyColumn: string;
  hasId: boolean;
}

const BATCH = 1000;

/** Double-quotes a Postgres identifier read from information_schema. */
const ident = (name: string) => `"${name.replace(/"/g, '""')}"`;

/** Masks credential-like columns (passwords, secrets, tokens, keys) in an exported row. */
export function redactRow(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) out[k] = SENSITIVE.test(k) && v != null ? '***' : v;
  return out;
}

/**
 * Exports every row the signed-in company owns, from every table that has a
 * company column, as newline-delimited JSON ({"table": ..., "row": ...} per
 * line, after a header line). Database backups cover all companies and are
 * run by the platform (docs/deployment/backup-and-restore.md); this is the
 * per-company copy a customer can take away.
 */
@Injectable()
export class CompanyExportService {
  private readonly logger = new Logger(CompanyExportService.name);

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /** Tables holding company-owned rows, with their company column. */
  async tables(): Promise<ExportTable[]> {
    const cols: Array<{ table_name: string; column_name: string }> = await this.dataSource.query(
      `SELECT c.table_name, c.column_name
         FROM information_schema.columns c
         JOIN information_schema.tables t
           ON t.table_schema = c.table_schema AND t.table_name = c.table_name AND t.table_type = 'BASE TABLE'
        WHERE c.table_schema = current_schema()
          AND c.column_name IN ('companyId', 'company_id', 'id')
        ORDER BY c.table_name`,
    );
    const byTable = new Map<string, Set<string>>();
    for (const c of cols) {
      const set = byTable.get(c.table_name) ?? new Set<string>();
      set.add(c.column_name);
      byTable.set(c.table_name, set);
    }
    const out: ExportTable[] = [];
    for (const [table, set] of byTable) {
      const companyColumn = set.has('companyId') ? 'companyId' : set.has('company_id') ? 'company_id' : null;
      if (!companyColumn) continue;
      out.push({ table, companyColumn, hasId: set.has('id') });
    }
    return out;
  }

  /** Yields the export, one NDJSON line at a time, for the signed-in company. */
  async *lines(): AsyncGenerator<string> {
    const companyId = TenantContext.companyId();
    if (!companyId) {
      throw new ForbiddenException('Choose a company before exporting its data');
    }
    const tables = await this.tables();
    yield `${JSON.stringify({ format: 'optiforge-company-export', version: 1, companyId, exportedAt: new Date().toISOString(), tables: tables.map((t) => t.table) })}\n`;
    let total = 0;
    for (const t of tables) {
      const col = ident(t.companyColumn);
      const from = ident(t.table);
      if (t.hasId) {
        // Keyset pages on id (as text so uuid and integer keys both work).
        let after = '';
        for (;;) {
          const rows: Record<string, unknown>[] = await this.dataSource.query(
            `SELECT * FROM ${from} WHERE ${col}::text = $1 AND "id"::text > $2 ORDER BY "id"::text LIMIT ${BATCH}`,
            [companyId, after],
          );
          for (const row of rows) yield `${JSON.stringify({ table: t.table, row: redactRow(row) })}\n`;
          total += rows.length;
          if (rows.length < BATCH) break;
          after = String(rows[rows.length - 1].id);
        }
      } else {
        for (let offset = 0; ; offset += BATCH) {
          const rows: Record<string, unknown>[] = await this.dataSource.query(
            `SELECT * FROM ${from} WHERE ${col}::text = $1 ORDER BY ctid LIMIT ${BATCH} OFFSET ${offset}`,
            [companyId],
          );
          for (const row of rows) yield `${JSON.stringify({ table: t.table, row: redactRow(row) })}\n`;
          total += rows.length;
          if (rows.length < BATCH) break;
        }
      }
    }
    this.logger.log(`Company ${companyId} exported ${total} rows from ${tables.length} tables by ${TenantContext.current()?.userId ?? 'unknown'}`);
  }
}
