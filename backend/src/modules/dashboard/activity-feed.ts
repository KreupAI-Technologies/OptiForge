/**
 * Recent business activity for the command-center dashboard, read from the
 * audit trail (audit_events). Only business documents are shown, and an
 * update only when it changed the document's status.
 */

export interface ActivitySource {
  /** Entity class name as the audit trail stores it. */
  entityName: string;
  /** What the dashboard calls it. */
  label: string;
  /** Column holding the document number or name. */
  numberField: string;
  /** Module icon key on the frontend. */
  module: string;
}

export const ACTIVITY_SOURCES: ActivitySource[] = [
  {
    entityName: 'PurchaseOrder',
    label: 'Purchase order',
    numberField: 'poNumber',
    module: 'procurement',
  },
  {
    entityName: 'WorkOrder',
    label: 'Work order',
    numberField: 'workOrderNumber',
    module: 'production',
  },
  { entityName: 'Shipment', label: 'Shipment', numberField: 'shipmentNumber', module: 'logistics' },
  { entityName: 'Invoice', label: 'Invoice', numberField: 'invoiceNumber', module: 'finance' },
  { entityName: 'Payment', label: 'Payment', numberField: 'paymentNumber', module: 'finance' },
  { entityName: 'JournalEntry', label: 'Journal', numberField: 'journalNumber', module: 'finance' },
  { entityName: 'Lead', label: 'Lead', numberField: 'firstName', module: 'crm' },
  { entityName: 'Employee', label: 'Employee', numberField: 'employeeCode', module: 'hr' },
  { entityName: 'Project', label: 'Project', numberField: 'projectCode', module: 'projects' },
  {
    entityName: 'ServiceRequestRecord',
    label: 'Service request',
    numberField: 'requestNumber',
    module: 'after-sales',
  },
  {
    entityName: 'CostEstimate',
    label: 'Estimate',
    numberField: 'estimateNumber',
    module: 'estimation',
  },
];

export const ACTIVITY_ENTITY_NAMES = ACTIVITY_SOURCES.map((s) => s.entityName);

export interface AuditEventLike {
  id: string;
  occurredAt: Date;
  action: string;
  entityName: string;
  entityId: string | null;
  changes: Record<string, unknown> | null;
}

export interface ActivityItem {
  id: string;
  at: string;
  module: string;
  title: string;
  detail: string;
}

function asText(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  return null;
}

/** Turns an audit event into a feed line, or null when it isn't worth showing. */
export function describeActivity(
  event: AuditEventLike,
  knownRef?: string | null,
): ActivityItem | null {
  const source = ACTIVITY_SOURCES.find((s) => s.entityName === event.entityName);
  if (!source) return null;
  const changes = event.changes ?? {};

  // Insert/remove store plain values; update stores { field: { from, to } }.
  const plain = (field: string) => asText(changes[field]);
  const changed = (field: string): { from: string | null; to: string | null } | null => {
    const c = changes[field];
    if (c && typeof c === 'object' && 'to' in (c as object)) {
      const v = c as { from?: unknown; to?: unknown };
      return { from: asText(v.from), to: asText(v.to) };
    }
    return null;
  };

  const ref =
    (event.action === 'update' ? changed(source.numberField)?.to : plain(source.numberField)) ??
    knownRef ??
    (event.entityId ? `#${event.entityId.slice(0, 8)}` : '');

  let detail: string;
  if (event.action === 'insert') {
    const status = plain('status');
    detail = status ? `Created (${status})` : 'Created';
  } else if (event.action === 'update') {
    const status = changed('status');
    if (!status?.to) return null;
    detail = status.from ? `${status.from} → ${status.to}` : `Now ${status.to}`;
  } else if (event.action === 'remove' || event.action === 'soft-remove') {
    detail = 'Deleted';
  } else {
    return null;
  }

  return {
    id: event.id,
    at: new Date(event.occurredAt).toISOString(),
    module: source.module,
    title: `${source.label} ${ref}`.trim(),
    detail,
  };
}

/** Document number recorded when the row was created (insert events only). */
export function insertedRef(event: AuditEventLike): string | null {
  if (event.action !== 'insert') return null;
  const source = ACTIVITY_SOURCES.find((s) => s.entityName === event.entityName);
  return source ? asText((event.changes ?? {})[source.numberField]) : null;
}
