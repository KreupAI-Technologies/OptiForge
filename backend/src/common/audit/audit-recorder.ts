import { EntityManager, EntityMetadata } from 'typeorm';
import { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { RequestContext } from '../logging/request-context';
import { TenantContext } from '../tenancy/tenant-context';
import { AuditAction, AuditEvent } from './audit-event.entity';

export const SENSITIVE =
  /pass(word)?|secret|token|hash|salt|mfa|otp|totp|recovery|api[-_]?key|private[-_]?key/i;
const MAX_STRING = 2000;
const SKIP_TABLES = new Set(['audit_events', 'typeorm_migrations']);

export function isAudited(metadata: EntityMetadata | undefined): metadata is EntityMetadata {
  if (!metadata || SKIP_TABLES.has(metadata.tableName)) {
    return false;
  }
  const extra = (process.env.AUDIT_EXCLUDE_TABLES ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return !extra.includes(metadata.tableName);
}

/** Only changes made on behalf of a signed-in user are recorded. */
export function auditActor(): { userId: string | null; companyId: string | null } | null {
  const tenant = TenantContext.current();
  if (!tenant?.userId) {
    return null;
  }
  return { userId: tenant.userId, companyId: tenant.companyId ?? null };
}

export function safeValue(property: string, value: unknown): unknown {
  if (value === undefined) {
    return undefined;
  }
  if (SENSITIVE.test(property)) {
    return value === null ? null : '***';
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Buffer.isBuffer(value)) {
    return `<${value.length} bytes>`;
  }
  if (typeof value === 'string' && value.length > MAX_STRING) {
    return `${value.slice(0, MAX_STRING)}…`;
  }
  if (typeof value === 'function') {
    return undefined;
  }
  if (value && typeof value === 'object') {
    try {
      const json = JSON.stringify(value);
      return json.length > MAX_STRING * 4 ? '<large object>' : JSON.parse(json);
    } catch {
      return '<unserializable>';
    }
  }
  return value;
}

/** Column values of an entity (relations left out), masked. */
export function snapshot(metadata: EntityMetadata, entity: Record<string, unknown> | undefined) {
  if (!entity) {
    return null;
  }
  const out: Record<string, unknown> = {};
  for (const column of metadata.columns) {
    if (column.relationMetadata) {
      continue;
    }
    const value = safeValue(column.propertyName, column.getEntityValue(entity));
    if (value !== undefined) {
      out[column.propertyPath] = value;
    }
  }
  return out;
}

export function entityIdOf(
  metadata: EntityMetadata,
  entity: Record<string, unknown> | undefined,
): string | null {
  if (!entity) {
    return null;
  }
  const ids = metadata.primaryColumns.map((c) => c.getEntityValue(entity));
  if (ids.some((v) => v === undefined || v === null)) {
    return null;
  }
  return ids.map(String).join(':');
}

export async function writeAudit(
  manager: EntityManager,
  metadata: EntityMetadata,
  rows: {
    action: AuditAction;
    entityId: string | null;
    companyId?: unknown;
    changes: Record<string, unknown> | null;
  }[],
): Promise<void> {
  const actor = auditActor();
  if (!actor || rows.length === 0) {
    return;
  }
  const correlationId = RequestContext.correlationId() ?? null;
  const values = rows.map((r) => ({
    companyId: typeof r.companyId === 'string' && r.companyId ? r.companyId : actor.companyId,
    userId: actor.userId,
    correlationId,
    action: r.action,
    entityName: metadata.name,
    tableName: metadata.tableName,
    entityId: r.entityId,
    changes: r.changes,
  }));
  await manager
    .createQueryBuilder()
    .insert()
    .into(AuditEvent)
    .values(values as QueryDeepPartialEntity<AuditEvent>[])
    .callListeners(false)
    .execute();
}
