import type { ReplenishmentSchedule } from '../entities/replenishment.entity';

const HOUR = 3_600_000;
const STEP: Record<ReplenishmentSchedule, number> = {
  // Real-time configs act on each low-stock event; the hourly pass catches
  // anything an event missed (stock that fell while the server was down).
  realtime: HOUR,
  hourly: HOUR,
  daily: 24 * HOUR,
  weekly: 7 * 24 * HOUR,
};

/** When a configuration runs next after a run at `from`. */
export function nextRunAfter(schedule: ReplenishmentSchedule | string, from: Date): Date {
  return new Date(from.getTime() + (STEP[schedule as ReplenishmentSchedule] ?? STEP.daily));
}

/** An enabled configuration is due when it never ran or its next run has come. */
export function isDue(
  config: { enabled: boolean; nextRun?: Date | string | null },
  now: Date,
): boolean {
  if (!config.enabled) return false;
  if (!config.nextRun) return true;
  return new Date(config.nextRun).getTime() <= now.getTime() + 60_000;
}

const glob = (pattern: string) =>
  new RegExp(
    '^' +
      pattern
        .trim()
        .replace(/[.+^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '.*')
        .replace(/\?/g, '.') +
      '$',
    'i',
  );

/**
 * Whether an item falls under a configuration. Category must equal the
 * item's (case-insensitive) when set. The item pattern is a comma-separated
 * list of wildcards (`RM-*, *BOLT*`) matched against the item code or name;
 * empty means every item.
 */
export function matchesConfig(
  config: { category?: string | null; itemPattern?: string | null },
  item: { itemCode: string; itemName: string; category?: string | null },
): boolean {
  const category = config.category?.trim();
  if (
    category &&
    category.toLowerCase() !==
      String(item.category ?? '')
        .trim()
        .toLowerCase()
  )
    return false;
  const patterns = String(config.itemPattern ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (!patterns.length) return true;
  return patterns.some((p) => {
    const re = glob(p);
    return re.test(item.itemCode) || re.test(item.itemName);
  });
}

/**
 * "Auto approve" sends a new requisition straight into the approval queue
 * (Submitted) instead of leaving it as a draft. Approval itself stays with a
 * person: nobody may approve what they raised. A value cap above zero keeps
 * larger requisitions as drafts for a buyer to check first.
 */
export function shouldSubmit(
  config: { autoApprove: boolean; maxOrderValue?: number | string | null },
  totalCost: number,
): boolean {
  if (!config.autoApprove) return false;
  const cap = Number(config.maxOrderValue) || 0;
  return cap <= 0 || totalCost <= cap;
}

/** Share of attempted items that ended on a requisition, as a percentage. */
export function successRate(counts: { raised: number; skipped: number; failed: number }): number {
  const attempted = counts.raised + counts.skipped + counts.failed;
  if (!attempted) return 100;
  return Math.round(((counts.raised + counts.skipped) / attempted) * 10000) / 100;
}
