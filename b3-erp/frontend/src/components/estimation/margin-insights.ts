import type { Pricing } from '@/services/estimation-pricing.service';

/** How far below its target a quote may sit before it counts as at risk (percentage points). */
export const AT_RISK_POINTS = 2;

export type MarginStatus = 'healthy' | 'below-target' | 'at-risk' | 'no-target';

export interface MarginRow {
  id: string;
  pricingNumber: string;
  title: string;
  customer: string;
  status: string;
  cost: number;
  price: number;
  margin: number;
  /** Margin on cost, as pricing calculates it (margin / cost). */
  marginPercent: number;
  targetPercent: number | null;
  variance: number | null;
  health: MarginStatus;
}

export interface CustomerMargin {
  customer: string;
  quotes: number;
  cost: number;
  margin: number;
  marginPercent: number;
}

const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export function marginRow(p: Pricing): MarginRow {
  const cost = num(p.baseCost);
  const margin = num(p.markupAmount) - num(p.discountAmount);
  const price = cost + margin;
  const marginPercent = cost > 0 ? (margin / cost) * 100 : 0;
  const target = num(p.targetMarginPercentage) > 0 ? num(p.targetMarginPercentage) : null;
  const variance = target === null ? null : marginPercent - target;
  const health: MarginStatus =
    variance === null ? 'no-target' : variance >= 0 ? 'healthy' : variance >= -AT_RISK_POINTS ? 'below-target' : 'at-risk';
  return {
    id: p.id,
    pricingNumber: p.pricingNumber,
    title: p.title,
    customer: p.customerName || 'No customer',
    status: p.status,
    cost,
    price,
    margin,
    marginPercent,
    targetPercent: target,
    variance,
    health,
  };
}

/** Margin by customer, weighted by cost. */
export function byCustomer(rows: MarginRow[]): CustomerMargin[] {
  const map = new Map<string, CustomerMargin>();
  for (const r of rows) {
    const c = map.get(r.customer) ?? { customer: r.customer, quotes: 0, cost: 0, margin: 0, marginPercent: 0 };
    c.quotes += 1;
    c.cost += r.cost;
    c.margin += r.margin;
    map.set(r.customer, c);
  }
  return [...map.values()]
    .map((c) => ({ ...c, marginPercent: c.cost > 0 ? (c.margin / c.cost) * 100 : 0 }))
    .sort((a, b) => b.margin - a.margin);
}

export function totals(rows: MarginRow[]) {
  const cost = rows.reduce((s, r) => s + r.cost, 0);
  const margin = rows.reduce((s, r) => s + r.margin, 0);
  return {
    quotes: rows.length,
    cost,
    margin,
    marginPercent: cost > 0 ? (margin / cost) * 100 : 0,
    belowTarget: rows.filter((r) => r.health === 'below-target' || r.health === 'at-risk').length,
  };
}
