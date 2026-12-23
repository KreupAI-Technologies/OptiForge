interface Buyer {
  lifetimeValue: number;
  totalOrders: number;
  customerClassification: string;
}

/** The rules the customer list shows under "Auto-Segmentation Rules", strictest first. */
const RULES = [
  { segment: 'VIP', value: 1_000_000, orders: 50, classes: ['A'] },
  { segment: 'Enterprise', value: 500_000, orders: 30, classes: ['A', 'B'] },
  { segment: 'SMB', value: 200_000, orders: 15, classes: ['B', 'C'] },
] as const;

export const AUTO_SEGMENTS = RULES.map((r) => r.segment);

/** The segment a customer qualifies for, or null when no rule covers it. */
export function autoSegment(c: Buyer): (typeof RULES)[number]['segment'] | null {
  const rule = RULES.find(
    (r) =>
      c.lifetimeValue > r.value &&
      c.totalOrders > r.orders &&
      (r.classes as readonly string[]).includes(c.customerClassification),
  );
  return rule?.segment ?? null;
}
