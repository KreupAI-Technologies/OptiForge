/**
 * Sales forecast per month and per sales person, from the leads and the sales
 * targets. Committed is the open value at 75% probability or more, best case at
 * 40% or more; a target spread over several months counts evenly in each.
 */
export interface ForecastLead {
  status: string;
  estimatedValue: unknown;
  probability: unknown;
  estimatedCloseDate?: Date | string | null;
  wonAt?: Date | string | null;
  updatedAt?: Date | string | null;
  assignedTo?: string | null;
}

export interface ForecastTarget {
  type?: string | null;
  target: unknown;
  assignedTo?: string | null;
  startDate?: Date | string | null;
  endDate?: Date | string | null;
}

export interface ForecastFigures {
  count: number;
  value: number;
  weighted: number;
  committed: number;
  bestCase: number;
  closed: number;
  target: number;
}

export const UNSCHEDULED = 'Unscheduled';
const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const round = Math.round;

export function monthKey(v: Date | string | null | undefined): string | null {
  if (!v) return null;
  // A date column arrives as YYYY-MM-DD: its month must not depend on the time zone.
  if (typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(v)) return v.slice(0, 7);
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** The months a target runs over, as YYYY-MM keys (at most five years). */
export function targetMonths(t: Pick<ForecastTarget, 'startDate' | 'endDate'>): string[] {
  const first = monthKey(t.startDate);
  const last = monthKey(t.endDate) ?? first;
  if (!first || !last || last < first) return [];
  const [year, month] = first.split('-').map(Number);
  const keys: string[] = [];
  for (let i = 0; i < 60; i += 1) {
    const key = monthKey(new Date(year, month - 1 + i, 1))!;
    if (key > last) break;
    keys.push(key);
  }
  return keys;
}

const empty = (): ForecastFigures => ({
  count: 0,
  value: 0,
  weighted: 0,
  committed: 0,
  bestCase: 0,
  closed: 0,
  target: 0,
});

function addOpen(f: ForecastFigures, lead: ForecastLead): void {
  const value = num(lead.estimatedValue);
  const probability = num(lead.probability);
  f.count += 1;
  f.value += value;
  f.weighted += (value * probability) / 100;
  if (probability >= 75) f.committed += value;
  if (probability >= 40) f.bestCase += value;
}

function rounded(f: ForecastFigures): ForecastFigures {
  return {
    count: f.count,
    value: f.value,
    weighted: round(f.weighted),
    committed: round(f.committed),
    bestCase: round(f.bestCase),
    closed: round(f.closed),
    target: round(f.target),
  };
}

export function forecastReport(leads: ForecastLead[], targets: ForecastTarget[], now = new Date()) {
  const months = new Map<string, ForecastFigures>();
  const owners = new Map<string, ForecastFigures & { won: number; lost: number }>();
  const month = (key: string) => {
    if (!months.has(key)) months.set(key, empty());
    return months.get(key)!;
  };
  const owner = (name: string) => {
    if (!owners.has(name)) owners.set(name, { ...empty(), won: 0, lost: 0 });
    return owners.get(name)!;
  };

  for (const lead of leads) {
    const person = lead.assignedTo?.trim() ? owner(lead.assignedTo.trim()) : null;
    if (lead.status === 'won') {
      const value = num(lead.estimatedValue);
      const key = monthKey(lead.wonAt ?? lead.updatedAt);
      if (key) month(key).closed += value;
      if (person) {
        person.won += 1;
        person.closed += value;
      }
    } else if (lead.status === 'lost') {
      if (person) person.lost += 1;
    } else {
      addOpen(month(monthKey(lead.estimatedCloseDate) ?? UNSCHEDULED), lead);
      if (person) addOpen(person, lead);
    }
  }

  const thisYear = String(now.getFullYear());
  const individual = targets.filter((t) => (t.type ?? 'individual') === 'individual');
  // Team targets repeat the people's own, so they count only when nobody has one.
  for (const t of individual.length ? individual : targets) {
    const keys = targetMonths(t);
    const share = keys.length ? num(t.target) / keys.length : 0;
    for (const key of keys) {
      month(key).target += share;
      if (key.startsWith(thisYear) && t.assignedTo?.trim())
        owner(t.assignedTo.trim()).target += share;
    }
  }

  return {
    byMonth: Array.from(months.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, f]) => ({ month: key, ...rounded(f) })),
    byOwner: Array.from(owners.entries())
      .map(([name, f]) => {
        const decided = f.won + f.lost;
        return {
          owner: name,
          ...rounded(f),
          won: f.won,
          lost: f.lost,
          winRate: decided ? round((f.won / decided) * 100) : null,
        };
      })
      .sort((a, b) => b.value - a.value),
  };
}
