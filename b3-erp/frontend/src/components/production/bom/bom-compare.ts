/**
 * Component-by-component comparison of two BOMs (usually two versions of the
 * same product). Lines are matched by item id, else item code.
 */
import type { BOM, BOMComponent } from '@/services/bom.service';

export type ChangeType = 'unchanged' | 'added' | 'removed' | 'quantity-changed' | 'cost-changed' | 'both-changed';

export interface ComponentComparison {
  id: string;
  itemCode: string;
  itemName: string;
  category: string;
  changeType: ChangeType;
  version1Quantity: number | null;
  version2Quantity: number | null;
  version1UnitCost: number | null;
  version2UnitCost: number | null;
  version1TotalCost: number | null;
  version2TotalCost: number | null;
  quantityChange: number;
  quantityChangePercent: number;
  costChange: number;
  costChangePercent: number;
  unit: string;
}

const key = (c: BOMComponent) => c.itemId || c.itemCode;
const round = (n: number) => Math.round(n * 100) / 100;
const pct = (delta: number, base: number) => (base ? round((delta / base) * 100) : 0);
const lineTotal = (c: BOMComponent) => (c.totalCost ? Number(c.totalCost) : Number(c.unitCost ?? 0) * Number(c.quantity));

/** `newer` is version 1, `older` version 2 (the page's column order). */
export function compareBoms(newer: BOM, older: BOM): ComponentComparison[] {
  const sum = (list: BOMComponent[]) => {
    const map = new Map<string, BOMComponent>();
    for (const c of list) {
      const k = key(c);
      const prev = map.get(k);
      map.set(k, prev ? { ...prev, quantity: prev.quantity + c.quantity, totalCost: lineTotal(prev) + lineTotal(c) } : c);
    }
    return map;
  };
  const a = sum(newer.components);
  const b = sum(older.components);
  const keys = [...new Set([...a.keys(), ...b.keys()])];
  return keys.map((k) => {
    const n = a.get(k);
    const o = b.get(k);
    const any = (n ?? o)!;
    const q1 = n ? n.quantity : null;
    const q2 = o ? o.quantity : null;
    const u1 = n ? Number(n.unitCost ?? 0) : null;
    const u2 = o ? Number(o.unitCost ?? 0) : null;
    const t1 = n ? round(lineTotal(n)) : null;
    const t2 = o ? round(lineTotal(o)) : null;
    let changeType: ChangeType;
    if (!o) changeType = 'added';
    else if (!n) changeType = 'removed';
    else {
      const qty = Math.abs((q1 ?? 0) - (q2 ?? 0)) > 1e-9;
      const cost = Math.abs((u1 ?? 0) - (u2 ?? 0)) > 0.005;
      changeType = qty && cost ? 'both-changed' : qty ? 'quantity-changed' : cost ? 'cost-changed' : 'unchanged';
    }
    const quantityChange = round((q1 ?? 0) - (q2 ?? 0));
    const costChange = round((t1 ?? 0) - (t2 ?? 0));
    return {
      id: k,
      itemCode: any.itemCode,
      itemName: any.itemName,
      category: any.isPhantom ? 'Phantom' : '',
      changeType,
      version1Quantity: q1,
      version2Quantity: q2,
      version1UnitCost: u1,
      version2UnitCost: u2,
      version1TotalCost: t1,
      version2TotalCost: t2,
      quantityChange,
      quantityChangePercent: pct(quantityChange, q2 ?? 0),
      costChange,
      costChangePercent: pct(costChange, t2 ?? 0),
      unit: any.uom,
    };
  });
}
