import type { CostEstimateItem } from '@/services/estimation-cost-estimate.service';

export const COST_CATEGORIES = ['materials', 'labor', 'equipment', 'overhead', 'subcontractor'] as const;
export type CostCategory = (typeof COST_CATEGORIES)[number];

/** A cost line as the costing screens show it. */
export interface CostFormItem {
  id: string;
  description: string;
  category: CostCategory;
  quantity: number;
  unit: string;
  unitCost: number;
  totalCost: number;
  /** The stored line, so a save keeps what the screen does not show. */
  stored?: Partial<CostEstimateItem>;
}

const TYPES: Record<CostCategory, CostEstimateItem['costType']> = {
  materials: 'Material', labor: 'Labor', equipment: 'Equipment', overhead: 'Overhead', subcontractor: 'Subcontractor',
};

/** The cost type decides the total a line counts in, so the screen follows it. */
export const categoryOf = (costType: unknown): CostCategory =>
  COST_CATEGORIES.find((c) => TYPES[c] === costType) ?? 'materials';

export const fromLines = (lines: CostEstimateItem[]): CostFormItem[] =>
  [...lines]
    .sort((a, b) => String(a.itemNumber).localeCompare(String(b.itemNumber), undefined, { numeric: true }))
    .map((l) => ({
      id: l.id,
      description: l.description ?? '',
      category: categoryOf(l.costType),
      quantity: Number(l.quantity) || 0,
      unit: l.unit ?? '',
      unitCost: Number(l.unitCost) || 0,
      totalCost: Number(l.totalCost) || 0,
      stored: l,
    }));

export const toLines = (items: CostFormItem[]): Partial<CostEstimateItem>[] =>
  items.map((item, index) => ({
    itemNumber: String(index + 1),
    description: item.description,
    // The group a line was filed under stays, unless its type was changed here.
    category: item.stored?.category && categoryOf(item.stored.costType) === item.category ? item.stored.category : item.category,
    costType: TYPES[item.category],
    unit: item.unit,
    quantity: item.quantity ?? 0,
    unitCost: item.unitCost ?? 0,
    totalCost: item.totalCost ?? 0,
    ...(item.stored?.notes ? { notes: item.stored.notes } : {}),
    ...(item.stored?.resourceRateId ? { resourceRateId: item.stored.resourceRateId } : {}),
  }));

/** Totals by category, then the percentages: works and office overhead on all lines, margin on the sum. */
export function costFigures(items: CostFormItem[], percent: { manufacturing: number; administrative: number; margin: number }) {
  const of = (c: CostCategory) => items.filter((i) => i.category === c).reduce((sum, i) => sum + (Number(i.totalCost) || 0), 0);
  const subtotal = COST_CATEGORIES.reduce((sum, c) => sum + of(c), 0);
  const total = subtotal * (1 + ((percent.manufacturing || 0) + (percent.administrative || 0)) / 100);
  const margin = (total * (percent.margin || 0)) / 100;
  return { materials: of('materials'), labor: of('labor'), equipment: of('equipment'), overhead: of('overhead'), subcontractor: of('subcontractor'), subtotal, total, margin, price: total + margin };
}
