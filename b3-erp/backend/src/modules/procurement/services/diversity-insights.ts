/**
 * Supplier diversity from records the company keeps: a vendor's
 * classification is its supplier_diversity_programs row (supplierId set), or
 * MSME when the vendor master carries an Udyam/MSME registration; goals are
 * program rows without a supplier. Spend is committed purchase orders.
 */

export const STANDARD = 'Standard';
export const MSME = 'MSME';
const CERTIFIED = new Set(['certified', 'active', 'approved']);
/** Orders that commit spend: everything except drafts and dead orders. */
const NOT_SPEND = new Set(['draft', 'cancelled', 'rejected']);

export interface ProgramRow {
  supplierId?: string | null;
  category: string;
  certificationType?: string | null;
  status?: string | null;
  goalPercent?: number | string | null;
  updatedAt?: Date | string | null;
}

export interface VendorRow {
  id: string;
  name: string;
  msmeRegistration?: string | null;
}

export interface OrderRow {
  vendorId?: string | null;
  poDate?: Date | string | null;
  totalAmount?: number | string | null;
  status?: string | null;
}

export interface ClassifiedVendor {
  vendorId: string;
  vendorName: string;
  classification: string;
  certificationType: string | null;
  certified: boolean;
  source: 'program' | 'msme' | 'none';
  spend: number;
}

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export function classifyVendors(
  vendors: VendorRow[],
  programs: ProgramRow[],
  orders: OrderRow[],
): ClassifiedVendor[] {
  const latest = new Map<string, ProgramRow>();
  for (const p of programs) {
    if (!p.supplierId) continue;
    const cur = latest.get(p.supplierId);
    if (!cur || new Date(p.updatedAt ?? 0) > new Date(cur.updatedAt ?? 0))
      latest.set(p.supplierId, p);
  }
  const spend = new Map<string, number>();
  for (const o of orders) {
    if (!o.vendorId || NOT_SPEND.has(String(o.status ?? '').toLowerCase())) continue;
    spend.set(o.vendorId, (spend.get(o.vendorId) ?? 0) + num(o.totalAmount));
  }
  return vendors.map((v) => {
    const p = latest.get(v.id);
    const msme = !!v.msmeRegistration?.trim();
    if (p && String(p.status ?? '').toLowerCase() !== 'inactive') {
      return {
        vendorId: v.id,
        vendorName: v.name,
        classification: p.category,
        certificationType: p.certificationType ?? null,
        certified: CERTIFIED.has(String(p.status ?? '').toLowerCase()),
        source: 'program' as const,
        spend: spend.get(v.id) ?? 0,
      };
    }
    return {
      vendorId: v.id,
      vendorName: v.name,
      classification: msme ? MSME : STANDARD,
      certificationType: msme ? 'Udyam registration' : null,
      certified: msme,
      source: msme ? ('msme' as const) : ('none' as const),
      spend: spend.get(v.id) ?? 0,
    };
  });
}

/** Committed spend of all orders, including orders whose vendor isn't in the vendor master. */
export function committedSpend(orders: OrderRow[]): number {
  return orders.reduce(
    (s, o) => (NOT_SPEND.has(String(o.status ?? '').toLowerCase()) ? s : s + num(o.totalAmount)),
    0,
  );
}

/** The overall diverse-spend goal: a goal row for 'All'/'Overall', else the largest goal set. */
export function overallGoal(programs: ProgramRow[]): number | null {
  const goals = programs.filter(
    (p) =>
      !p.supplierId &&
      p.goalPercent !== null &&
      p.goalPercent !== undefined &&
      p.goalPercent !== '',
  );
  if (!goals.length) return null;
  const overall = goals.find((g) => /^(all|overall|total)$/i.test(g.category.trim()));
  return overall ? num(overall.goalPercent) : Math.max(...goals.map((g) => num(g.goalPercent)));
}

export interface DiversityMonth {
  month: string;
  diverseSpend: number;
  totalSpend: number;
  target: number | null;
}

export function monthlySpend(
  classified: ClassifiedVendor[],
  orders: OrderRow[],
  goal: number | null,
  now: Date,
  labels: string[],
  months = 6,
): DiversityMonth[] {
  const diverse = new Set(
    classified.filter((c) => c.classification !== STANDARD).map((c) => c.vendorId),
  );
  const out: Array<DiversityMonth & { key: string }> = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    out.push({
      key: `${d.getUTCFullYear()}-${d.getUTCMonth()}`,
      month: labels[d.getUTCMonth()],
      diverseSpend: 0,
      totalSpend: 0,
      target: null,
    });
  }
  for (const o of orders) {
    if (!o.poDate || NOT_SPEND.has(String(o.status ?? '').toLowerCase())) continue;
    const d = new Date(o.poDate);
    const b = out.find((x) => x.key === `${d.getUTCFullYear()}-${d.getUTCMonth()}`);
    if (!b) continue;
    const amt = num(o.totalAmount);
    b.totalSpend += amt;
    if (o.vendorId && diverse.has(o.vendorId)) b.diverseSpend += amt;
  }
  return out.map(({ key: _k, ...m }) => ({
    ...m,
    target: goal === null ? null : Math.round((m.totalSpend * goal) / 100),
  }));
}
