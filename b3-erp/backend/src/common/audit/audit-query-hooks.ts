import { DeleteQueryBuilder, UpdateQueryBuilder } from 'typeorm';
import { SoftDeleteQueryBuilder } from 'typeorm/query-builder/SoftDeleteQueryBuilder';
import { AuditAction } from './audit-event.entity';
import { auditActor, isAudited, safeValue, writeAudit } from './audit-recorder';

const INSTALLED = Symbol.for('optiforge.auditQueryHooks');

/**
 * Repository.update/delete/softDelete by criteria and query-builder writes
 * never load the rows, so the entity subscriber cannot tell which records
 * changed. These hooks add RETURNING <primary key> to such statements
 * (PostgreSQL) and write one audit event per affected row, in the caller's
 * transaction when there is one. save()/remove() go through the subscriber
 * instead (their statements run with listeners off and are skipped here).
 */
export function installAuditQueryHooks(): void {
  wrap(UpdateQueryBuilder.prototype, (qb) => ({
    action: 'update',
    changes: setValues(qb),
  }));
  wrap(DeleteQueryBuilder.prototype, () => ({ action: 'remove', changes: null }));
  wrap(SoftDeleteQueryBuilder.prototype, (qb) => ({
    action: qb.expressionMap.queryType === 'restore' ? 'recover' : 'soft-remove',
    changes: null,
  }));
}

type Describe = (qb: any) => { action: AuditAction; changes: Record<string, unknown> | null };

function wrap(proto: any, describe: Describe): void {
  if (proto[INSTALLED]) {
    return;
  }
  const original = proto.execute;
  proto.execute = async function auditedExecute(this: any) {
    const map = this.expressionMap;
    const metadata = map.mainAlias?.hasMetadata ? map.mainAlias.metadata : undefined;
    const tracked =
      map.callListeners === true &&
      this.connection?.driver?.options?.type === 'postgres' &&
      isAudited(metadata) &&
      !!auditActor() &&
      metadata.primaryColumns.length > 0;
    if (!tracked) {
      return original.call(this);
    }

    const addedReturning = map.returning === undefined || map.returning === '';
    if (addedReturning) {
      this.returning(
        metadata.primaryColumns
          .map((c: any) => c.databaseName)
          .map((n: string) => `"${n}"`)
          .join(', '),
      );
    }
    const result = await original.call(this);
    const rows: Record<string, unknown>[] = Array.isArray(result.raw) ? result.raw : [];
    if (addedReturning) {
      result.raw = [];
      map.returning = undefined;
    }
    const { action, changes } = describe(this);
    const manager = this.queryRunner?.manager ?? this.connection.manager;
    await writeAudit(
      manager,
      metadata,
      rows.map((row) => ({
        action,
        entityId: metadata.primaryColumns.map((c: any) => String(row[c.databaseName])).join(':'),
        changes,
      })),
    );
    return result;
  };
  proto[INSTALLED] = true;
}

function setValues(qb: any): Record<string, unknown> | null {
  const values = qb.expressionMap.valuesSet;
  if (!values || typeof values !== 'object') {
    return null;
  }
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(values)) {
    if (typeof value === 'function') {
      continue;
    } // raw SQL expressions
    out[key] = { to: safeValue(key, value) };
  }
  return out;
}
