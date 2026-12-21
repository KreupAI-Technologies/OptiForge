/**
 * Pure licence rules: which modules can be licensed, the subscription's
 * state on a date, and which user statuses hold a seat.
 */
export const LICENSABLE_MODULES: Array<{ code: string; name: string; covers: string }> = [
  {
    code: 'SALES',
    name: 'Sales & CRM',
    covers: 'CRM, quotations, CPQ, sales orders, invoices to customers',
  },
  { code: 'FINANCE', name: 'Finance', covers: 'Ledger, payables, receivables, banking, tax' },
  {
    code: 'PROCUREMENT',
    name: 'Procurement',
    covers: 'Requisitions, RFQs, purchase orders, vendors',
  },
  {
    code: 'INVENTORY',
    name: 'Inventory & Warehouse',
    covers: 'Items, stock, warehouses, movements',
  },
  { code: 'PRODUCTION', name: 'Production', covers: 'BOMs, work orders, shop floor, maintenance' },
  { code: 'QUALITY', name: 'Quality', covers: 'Inspections, NCRs, CAPA' },
  { code: 'LOGISTICS', name: 'Logistics', covers: 'Shipments, carriers, fleet, tracking' },
  { code: 'PROJECT', name: 'Projects', covers: 'Projects, installation, site work, estimation' },
  {
    code: 'SERVICE',
    name: 'After-sales & Support',
    covers: 'Service requests, warranties, helpdesk',
  },
  { code: 'HR', name: 'HR & Payroll', covers: 'Employees, attendance, leave, payroll' },
  { code: 'REPORTS', name: 'Reports & Analytics', covers: 'Report builder, scheduled reports' },
];

/** Modules that are never licensed separately. */
const ALWAYS_INCLUDED = new Set(['ADMIN', 'AUTHENTICATED']);

/** HR_CONFIDENTIAL follows HR. */
export function licenceModuleOf(module: string): string {
  return module === 'HR_CONFIDENTIAL' ? 'HR' : module;
}

export interface SubscriptionLike {
  modules?: string[] | null;
  validUntil?: string | null;
  graceDays?: number | null;
  seatLimit?: number | null;
}

export function moduleAllowed(
  sub: SubscriptionLike | null | undefined,
  module: string | null,
): boolean {
  if (!sub?.modules || !module || ALWAYS_INCLUDED.has(module)) return true;
  return sub.modules.includes(licenceModuleOf(module));
}

export type SubscriptionState = 'unlimited' | 'active' | 'expiring' | 'grace' | 'expired';

/** expiring = within 30 days of the end; grace = ended but within grace days; expired = read-only. */
export function subscriptionState(
  sub: SubscriptionLike | null | undefined,
  now = new Date(),
): SubscriptionState {
  if (!sub?.validUntil) return 'unlimited';
  const end = new Date(`${sub.validUntil}T23:59:59.999Z`).getTime();
  const t = now.getTime();
  if (t <= end) return t > end - 30 * 86_400_000 ? 'expiring' : 'active';
  const grace = (sub.graceDays ?? 14) * 86_400_000;
  return t <= end + grace ? 'grace' : 'expired';
}

/** Statuses that hold a seat: everyone who can or soon will sign in. */
export const SEAT_STATUSES = ['Active', 'Pending Activation', 'Locked'];

export function holdsSeat(status: string | null | undefined): boolean {
  return SEAT_STATUSES.includes(String(status));
}

export function subscriptionProblems(input: {
  seatLimit?: unknown;
  modules?: unknown;
  validUntil?: unknown;
  graceDays?: unknown;
}): string[] {
  const p: string[] = [];
  if (
    input.seatLimit != null &&
    (!Number.isInteger(input.seatLimit) || (input.seatLimit as number) < 1)
  )
    p.push('Seats must be a whole number of at least 1 (or empty for unlimited)');
  if (input.modules != null) {
    if (!Array.isArray(input.modules)) p.push('Modules must be a list');
    else {
      const known = new Set(LICENSABLE_MODULES.map((m) => m.code));
      const bad = (input.modules as unknown[]).filter((m) => !known.has(String(m)));
      if (bad.length) p.push(`Unknown modules: ${bad.join(', ')}`);
    }
  }
  if (
    input.validUntil != null &&
    (typeof input.validUntil !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(input.validUntil) ||
      Number.isNaN(Date.parse(input.validUntil)))
  ) {
    p.push('Valid until must be a date (YYYY-MM-DD)');
  }
  if (
    input.graceDays != null &&
    (!Number.isInteger(input.graceDays) ||
      (input.graceDays as number) < 0 ||
      (input.graceDays as number) > 90)
  ) {
    p.push('Grace period must be 0 to 90 days');
  }
  return p;
}
