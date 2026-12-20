/**
 * Delivery summary of the notifications this company's users received.
 * Pure folding over grouped counts; exported for tests.
 */

export interface GroupRow {
  type: string;
  priority: string;
  isRead: boolean;
  count: number;
}

export interface TypeSummary {
  type: string;
  count: number;
  unread: number;
}

export interface DeliverySummary {
  total: number;
  unread: number;
  readRate: number | null;
  byType: TypeSummary[];
  byPriority: Array<{ priority: string; count: number }>;
}

export function summarise(rows: GroupRow[]): DeliverySummary {
  const types = new Map<string, TypeSummary>();
  const priorities = new Map<string, number>();
  let total = 0;
  let unread = 0;
  for (const r of rows) {
    total += r.count;
    if (!r.isRead) unread += r.count;
    const t = types.get(r.type) ?? { type: r.type, count: 0, unread: 0 };
    t.count += r.count;
    if (!r.isRead) t.unread += r.count;
    types.set(r.type, t);
    priorities.set(r.priority, (priorities.get(r.priority) ?? 0) + r.count);
  }
  return {
    total,
    unread,
    readRate: total ? Math.round(((total - unread) / total) * 1000) / 10 : null,
    byType: [...types.values()].sort((a, b) => b.count - a.count || a.type.localeCompare(b.type)),
    byPriority: [...priorities.entries()]
      .map(([priority, count]) => ({ priority, count }))
      .sort((a, b) => b.count - a.count),
  };
}
