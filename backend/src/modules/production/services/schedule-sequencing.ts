/**
 * Re-sequences production schedule items per resource (GAP-23).
 *
 * - 'spt' (shortest processing time) minimises the average completion time;
 * - 'edd' (earliest due date) uses each item's current end time as its due date.
 * Items on a resource are then laid back to back from the schedule start.
 * Returns the items with new sequence/start/end and before/after metrics.
 */
export interface SequencedItem {
  resourceId?: string;
  /** Names the resource when an item has no resourceId. */
  workCenter?: string;
  duration?: number;
  startTime?: string;
  endTime?: string;
  sequence?: number;
  [key: string]: any;
}

export interface SequencingMetrics {
  makespanHours: number;
  averageCompletionHours: number;
}

const hours = (ms: number) => Math.round((ms / 3600000) * 100) / 100;

export function scheduleMetrics(items: SequencedItem[], start: Date): SequencingMetrics {
  if (items.length === 0) return { makespanHours: 0, averageCompletionHours: 0 };
  const ends = items.map((i) => (i.endTime ? new Date(i.endTime).getTime() : start.getTime()));
  const t0 = start.getTime();
  return {
    makespanHours: hours(Math.max(...ends) - t0),
    averageCompletionHours: hours(ends.reduce((s, e) => s + (e - t0), 0) / ends.length),
  };
}

export function resequence(
  items: SequencedItem[],
  start: Date,
  rule: 'spt' | 'edd' = 'spt',
): { items: SequencedItem[]; before: SequencingMetrics; after: SequencingMetrics } {
  const before = scheduleMetrics(items, start);
  const groups = new Map<string, SequencedItem[]>();
  for (const it of items) {
    const key = it.resourceId || it.workCenter || '__unassigned__';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(it);
  }
  const out: SequencedItem[] = [];
  for (const group of groups.values()) {
    const sorted = [...group].sort((a, b) => {
      if (rule === 'edd') {
        const da = a.endTime ? new Date(a.endTime).getTime() : Infinity;
        const db = b.endTime ? new Date(b.endTime).getTime() : Infinity;
        if (da !== db) return da - db;
      }
      return (Number(a.duration) || 0) - (Number(b.duration) || 0);
    });
    let t = start.getTime();
    sorted.forEach((it, idx) => {
      const durMs = Math.max(0, Number(it.duration) || 0) * 3600000;
      const s = new Date(t);
      t += durMs;
      out.push({
        ...it,
        sequence: idx + 1,
        startTime: s.toISOString(),
        endTime: new Date(t).toISOString(),
      });
    });
  }
  return { items: out, before, after: scheduleMetrics(out, start) };
}
