/** Figures for the interaction analysis screen, from crm_interactions. */
export interface InteractionRow {
  type?: string | null;
  outcome?: string | null;
  performedByName?: string | null;
  dateTime: Date | string;
  duration?: number | null;
  followUpRequired?: boolean | null;
}

const DAY = 24 * 60 * 60 * 1000;
const pct = (part: number, whole: number) =>
  whole ? Math.round((part / whole) * 1000) / 10 : null;

const POSITIVE = /^(positive|successful|success|interested|very interested|completed|won)\b/i;
const NEGATIVE = /^(negative|unsuccessful|not interested|no answer|lost)\b/i;

/** Positive outcomes among those recorded as positive or negative, in percent. */
function successRate(rows: InteractionRow[]): number | null {
  const good = rows.filter((r) => POSITIVE.test(r.outcome?.trim() ?? '')).length;
  const bad = rows.filter((r) => NEGATIVE.test(r.outcome?.trim() ?? '')).length;
  return pct(good, good + bad);
}

function change(current: number, previous: number): number | null {
  return previous ? Math.round(((current - previous) / previous) * 1000) / 10 : null;
}

function groups<T>(rows: T[], key: (r: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const r of rows) map.set(key(r), [...(map.get(key(r)) ?? []), r]);
  return map;
}

const typeOf = (r: InteractionRow) => r.type?.trim() || 'other';

export function interactionAnalysis(all: InteractionRow[], days: number, now = new Date()) {
  const at = (r: InteractionRow) => new Date(r.dateTime).getTime();
  const end = now.getTime();
  const start = days > 0 ? end - days * DAY : -Infinity;
  const rows = all.filter((r) => at(r) >= start && at(r) <= end);
  const before = days > 0 ? all.filter((r) => at(r) >= start - days * DAY && at(r) < start) : [];
  const beforeByType = groups(before, typeOf);
  const count = (list: InteractionRow[], ...types: string[]) =>
    list.filter((r) => types.includes(typeOf(r))).length;

  const month = (r: InteractionRow) => new Date(r.dateTime).toISOString().slice(0, 7);
  const byType = [...groups(rows, typeOf)]
    .map(([type, list]) => {
      const timed = list.filter((r) => Number(r.duration) > 0);
      return {
        type,
        count: list.length,
        change: change(list.length, beforeByType.get(type)?.length ?? 0),
        successRate: successRate(list),
        avgDuration: timed.length
          ? Math.round(timed.reduce((s, r) => s + Number(r.duration), 0) / timed.length)
          : null,
      };
    })
    .sort((a, b) => b.count - a.count);

  return {
    periodDays: days,
    totalInteractions: rows.length,
    change: change(rows.length, before.length),
    successRate: successRate(rows),
    followUpsRequiredCount: rows.filter((r) => r.followUpRequired).length,
    byType,
    byOutcome: [...groups(rows, (r) => r.outcome?.trim() || 'Not recorded')].map(
      ([outcome, list]) => ({ outcome, count: list.length }),
    ),
    byMonth: [...groups(rows, month)]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, list]) => {
        const calls = count(list, 'call', 'video_call');
        const emails = count(list, 'email');
        const meetings = count(list, 'meeting', 'demo');
        return {
          month: key,
          total: list.length,
          calls,
          emails,
          meetings,
          other: list.length - calls - emails - meetings,
        };
      }),
    byPerformer: [...groups(rows, (r) => r.performedByName?.trim() || 'Unassigned')]
      .map(([performer, list]) => ({
        performer,
        count: list.length,
        successRate: successRate(list),
        followUps: list.filter((r) => r.followUpRequired).length,
      }))
      .sort((a, b) => b.count - a.count),
  };
}
