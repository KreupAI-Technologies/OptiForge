import { listStart } from '@/lib/option-lists';

/**
 * Read-side helpers for the cost estimate view: line items from the
 * estimate's cost breakdowns, and its history from the recorded dates.
 */
export interface CostLine {
  id: string;
  description: string;
  category: 'materials' | 'labor' | 'overhead' | 'equipment';
  quantity: number;
  unit: string;
  unitCost: number;
  totalCost: number;
}

const n = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);

export function costLines(e: any): CostLine[] {
  const lines: CostLine[] = [];
  arr(e?.materialCostBreakdown).forEach((cat, ci) => {
    const items = arr(cat?.items);
    if (items.length === 0 && n(cat?.amount)) {
      lines.push({ id: `m-${ci}`, description: cat?.categoryName || 'Materials', category: 'materials', quantity: 1, unit: 'lot', unitCost: n(cat.amount), totalCost: n(cat.amount) });
    }
    items.forEach((it, ii) =>
      lines.push({ id: `m-${ci}-${ii}`, description: it?.itemName || cat?.categoryName || 'Material', category: 'materials', quantity: n(it?.quantity), unit: listStart('units'), unitCost: n(it?.unitCost), totalCost: n(it?.totalCost) }),
    );
  });
  arr(e?.laborCostBreakdown).forEach((l, i) =>
    lines.push({ id: `l-${i}`, description: l?.roleName || 'Labour', category: 'labor', quantity: n(l?.hours), unit: 'hrs', unitCost: n(l?.hourlyRate), totalCost: n(l?.totalCost) }),
  );
  arr(e?.equipmentCostBreakdown).forEach((q, i) =>
    lines.push({ id: `q-${i}`, description: q?.equipmentName || 'Equipment', category: 'equipment', quantity: n(q?.durationDays), unit: 'days', unitCost: n(q?.dailyRate), totalCost: n(q?.totalCost) }),
  );
  arr(e?.overheadCostBreakdown).forEach((o, i) =>
    lines.push({ id: `o-${i}`, description: o?.categoryName || 'Overhead', category: 'overhead', quantity: 1, unit: o?.isPercentage ? '%' : 'lot', unitCost: n(o?.amount), totalCost: n(o?.amount) }),
  );
  return lines;
}

export interface CostingEvent {
  at: string;
  title: string;
  by: string;
}

/** Recorded steps, newest first. */
export function costingEvents(e: any): CostingEvent[] {
  const out: CostingEvent[] = [];
  if (e?.createdAt) out.push({ at: String(e.createdAt), title: 'Estimate created', by: e.createdBy ?? '' });
  if (e?.submittedAt) out.push({ at: String(e.submittedAt), title: 'Submitted for approval', by: e.submittedBy ?? '' });
  if (e?.approvedAt) {
    const rejected = String(e?.status ?? '').toLowerCase() === 'rejected';
    out.push({ at: String(e.approvedAt), title: rejected ? 'Rejected' : 'Approved', by: e.approvedBy ?? '' });
  }
  if (e?.updatedAt && e.updatedAt !== e.createdAt) out.push({ at: String(e.updatedAt), title: 'Last updated', by: e.updatedBy ?? '' });
  return out.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
