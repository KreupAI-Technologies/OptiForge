/**
 * Pure calculations for the procurement automation dashboard: how the
 * company's automation rules ran, and how long purchase orders spend in each
 * stage (the work automation is meant to shorten).
 */

const DAY = 86_400_000;

export interface RunRow {
  outcome: string;
  startedAt: Date | string;
  notified?: number;
  mode?: string;
}

export interface RunMonth {
  month: string;
  matched: number;
  noMatch: number;
  skipped: number;
  failed: number;
}

/** Scheduled runs per month for the `months` months ending with `now`'s month. */
export function runTrend(runs: RunRow[], now: Date, months = 6, labels?: string[]): RunMonth[] {
  const out: Array<RunMonth & { key: string }> = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = `${d.getUTCFullYear()}-${d.getUTCMonth()}`;
    out.push({
      key,
      month: labels ? labels[d.getUTCMonth()] : key,
      matched: 0,
      noMatch: 0,
      skipped: 0,
      failed: 0,
    });
  }
  for (const r of runs) {
    if (r.mode && r.mode !== 'schedule') continue;
    const d = new Date(r.startedAt);
    const bucket = out.find((b) => b.key === `${d.getUTCFullYear()}-${d.getUTCMonth()}`);
    if (!bucket) continue;
    if (r.outcome === 'matched') bucket.matched++;
    else if (r.outcome === 'no_match') bucket.noMatch++;
    else if (r.outcome === 'skipped') bucket.skipped++;
    else if (r.outcome === 'failed') bucket.failed++;
  }
  return out.map(({ key: _key, ...rest }) => rest);
}

export interface CycleInput {
  pos: Array<{ id: string; poDate?: Date | string | null; approvedAt?: Date | string | null }>;
  receipts: Array<{ purchaseOrderId?: string | null; grnDate?: Date | string | null }>;
  invoices: Array<{ purchaseOrderId?: string | null; invoiceDate?: Date | string | null }>;
}

export interface StageTime {
  stage: string;
  from: string;
  to: string;
  /** Average days for stages that ended in the last `windowDays`; null without samples. */
  currentDays: number | null;
  currentSamples: number;
  /** Same for the window before that. */
  previousDays: number | null;
  previousSamples: number;
}

const ms = (v: Date | string | null | undefined): number | null => {
  if (!v) return null;
  const t = new Date(v).getTime();
  return Number.isNaN(t) ? null : t;
};

function firstBy<T extends { purchaseOrderId?: string | null }>(
  rows: T[],
  date: (r: T) => Date | string | null | undefined,
) {
  const first = new Map<string, number>();
  for (const r of rows) {
    const t = ms(date(r));
    if (!r.purchaseOrderId || t === null) continue;
    const prev = first.get(r.purchaseOrderId);
    if (prev === undefined || t < prev) first.set(r.purchaseOrderId, t);
  }
  return first;
}

/**
 * Average days per PO stage: order -> approval, approval -> first goods
 * receipt, first receipt -> first supplier invoice. A sample belongs to the
 * window its stage ended in; negative spans (back-dated documents) are ignored.
 */
export function cycleTimes(input: CycleInput, now: Date, windowDays = 90): StageTime[] {
  const receipt = firstBy(input.receipts, (r) => r.grnDate);
  const invoice = firstBy(input.invoices, (r) => r.invoiceDate);
  const stages = [
    {
      stage: 'Approval',
      from: 'PO date',
      to: 'approved',
      span: (po: CycleInput['pos'][number]) => [ms(po.poDate), ms(po.approvedAt)],
    },
    {
      stage: 'Receipt',
      from: 'approved',
      to: 'first goods receipt',
      span: (po: CycleInput['pos'][number]) => [ms(po.approvedAt), receipt.get(po.id) ?? null],
    },
    {
      stage: 'Invoicing',
      from: 'first goods receipt',
      to: 'first supplier invoice',
      span: (po: CycleInput['pos'][number]) => [
        receipt.get(po.id) ?? null,
        invoice.get(po.id) ?? null,
      ],
    },
  ];
  const end = now.getTime();
  const curStart = end - windowDays * DAY;
  const prevStart = curStart - windowDays * DAY;
  return stages.map((s) => {
    const cur: number[] = [];
    const prev: number[] = [];
    for (const po of input.pos) {
      const [a, b] = s.span(po);
      if (a === null || b === null || b < a || b > end) continue;
      const days = (b - a) / DAY;
      if (b >= curStart) cur.push(days);
      else if (b >= prevStart) prev.push(days);
    }
    const avg = (xs: number[]) =>
      xs.length ? Math.round((xs.reduce((x, y) => x + y, 0) / xs.length) * 10) / 10 : null;
    return {
      stage: s.stage,
      from: s.from,
      to: s.to,
      currentDays: avg(cur),
      currentSamples: cur.length,
      previousDays: avg(prev),
      previousSamples: prev.length,
    };
  });
}
