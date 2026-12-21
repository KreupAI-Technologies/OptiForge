import { EntityManager } from 'typeorm';
import { AuditEvent } from '../../../common/audit/audit-event.entity';

/** One change to a rate, read back from the audit trail. */
export interface RateHistoryEntry {
  id: string;
  resourceRateId: string;
  changeType: 'created' | 'updated' | 'deleted';
  field: string;
  previousValue: unknown;
  newValue: unknown;
  previousRate?: number;
  newRate?: number;
  changedBy: string | null;
  changedByName?: string;
  effectiveFrom: string;
}

/** Columns that carry a price: rates, charges, costs and the priced service list. */
const PRICE_FIELD = /rate|charge|cost|price|services|currency/i;

const asNumber = (v: unknown): number | undefined => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : undefined;
};

const shown = (v: unknown) =>
  v !== null && typeof v === 'object' ? JSON.stringify(v) : (v ?? null);

/** Turns audit events of one rate row into history entries, newest first. */
export function rateHistoryEntries(events: AuditEvent[]): RateHistoryEntry[] {
  const out: RateHistoryEntry[] = [];
  for (const e of events) {
    const when = new Date(e.occurredAt).toISOString();
    const changes = (e.changes ?? {}) as Record<string, any>;
    const base = { resourceRateId: e.entityId ?? '', changedBy: e.userId, effectiveFrom: when };
    if (e.action === 'insert' || e.action === 'remove') {
      for (const [field, value] of Object.entries(changes)) {
        if (!PRICE_FIELD.test(field) || value == null) continue;
        const created = e.action === 'insert';
        out.push({
          ...base,
          id: `${e.id}:${field}`,
          changeType: created ? 'created' : 'deleted',
          field,
          previousValue: created ? null : shown(value),
          newValue: created ? shown(value) : null,
          ...(created ? { newRate: asNumber(value) } : { previousRate: asNumber(value) }),
        });
      }
      continue;
    }
    if (e.action !== 'update') continue;
    for (const [field, change] of Object.entries(changes)) {
      if (!PRICE_FIELD.test(field) || !change || typeof change !== 'object') continue;
      const from = 'from' in change ? change.from : undefined;
      const to = change.to;
      if (asNumber(from) !== undefined && asNumber(from) === asNumber(to)) continue;
      out.push({
        ...base,
        id: `${e.id}:${field}`,
        changeType: 'updated',
        field,
        previousValue: shown(from),
        newValue: shown(to),
        previousRate: asNumber(from),
        newRate: asNumber(to),
      });
    }
  }
  return out.sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
}

/** Price history of one row of `tableName`, with the names of who changed it. */
export async function loadRateHistory(
  manager: EntityManager,
  tableName: string,
  id: string,
): Promise<RateHistoryEntry[]> {
  const events = await manager.getRepository(AuditEvent).find({
    where: { tableName, entityId: id },
    order: { occurredAt: 'DESC' },
    take: 500,
  });
  const entries = rateHistoryEntries(events);
  const userIds = [...new Set(entries.map((e) => e.changedBy).filter((v): v is string => !!v))];
  if (userIds.length) {
    const users: { id: string; name: string }[] = await manager.query(
      `SELECT id::text AS id, COALESCE(NULLIF(TRIM(CONCAT("firstName", ' ', "lastName")), ''), username) AS name
         FROM it_users WHERE id::text = ANY($1)`,
      [userIds],
    );
    const names = new Map(users.map((u) => [u.id, u.name]));
    for (const e of entries) if (e.changedBy) e.changedByName = names.get(e.changedBy);
  }
  return entries;
}
