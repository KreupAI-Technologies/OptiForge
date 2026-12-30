/** Expense claims added up for each department. */
type Row = Record<string, any>;

export interface DepartmentExpense {
  department: string;
  headCount: number;
  totalExpenses: number;
  travelExpenses: number;
  accommodationExpenses: number;
  mealsExpenses: number;
  suppliesExpenses: number;
  communicationExpenses: number;
  otherExpenses: number;
  avgPerEmployee: number;
  topSpender: string;
  topSpenderAmount: number;
  currency?: string;
}

type Bucket = 'travel' | 'accommodation' | 'meals' | 'supplies' | 'communication' | 'other';

const BUCKETS: [Bucket, RegExp][] = [
  ['accommodation', /accommodation|hotel|lodging/],
  ['travel', /travel|fuel|taxi|flight|conveyance/],
  ['meals', /food|meal|entertainment/],
  ['supplies', /suppl|stationery|tools|software|equipment/],
  ['communication', /communication|phone|internet/],
];

export const bucketOf = (category: unknown): Bucket => {
  const text = String(category ?? '').toLowerCase();
  return BUCKETS.find(([, words]) => words.test(text))?.[0] ?? 'other';
};

/**
 * Whether a date falls in the financial year that starts in April of `year`
 * and, unless it is "all", in the quarter ("q1" is April to June).
 */
export const inPeriod = (date: unknown, year: number, quarter: string): boolean => {
  const [y, m] = String(date ?? '').split('-').map(Number);
  if ((m >= 4 ? y : y - 1) !== year) return false;
  return quarter === 'all' || `q${Math.floor(((m + 8) % 12) / 3) + 1}` === quarter.toLowerCase();
};

export function departmentExpenses(claims: readonly Row[], employees: readonly Row[]): DepartmentExpense[] {
  const heads = new Map<string, number>();
  for (const e of employees) {
    const name = e.department?.name;
    if (name && e.status !== 'Exited') heads.set(name, (heads.get(name) ?? 0) + 1);
  }
  const groups = new Map<string, Row[]>();
  // An advance is money paid ahead of a claim, not an expense of its own.
  for (const c of claims) {
    if (c.kind === 'advance' || ['rejected', 'draft', 'cancelled'].includes(String(c.status).toLowerCase())) continue;
    const name = c.department || 'No department';
    groups.set(name, [...(groups.get(name) ?? []), c]);
  }
  return [...groups].map(([department, rows]) => {
    const sums: Record<Bucket, number> = {
      travel: 0,
      accommodation: 0,
      meals: 0,
      supplies: 0,
      communication: 0,
      other: 0,
    };
    const people = new Map<string, number>();
    for (const r of rows) {
      const amount = Number(r.amount) || 0;
      sums[bucketOf(r.category)] += amount;
      const who = r.employeeName ?? '';
      people.set(who, (people.get(who) ?? 0) + amount);
    }
    const total = Object.values(sums).reduce((a, b) => a + b, 0);
    const [topSpender, topSpenderAmount] = [...people].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
    const headCount = heads.get(department) ?? people.size;
    return {
      department,
      headCount,
      totalExpenses: total,
      travelExpenses: sums.travel,
      accommodationExpenses: sums.accommodation,
      mealsExpenses: sums.meals,
      suppliesExpenses: sums.supplies,
      communicationExpenses: sums.communication,
      otherExpenses: sums.other,
      avgPerEmployee: headCount > 0 ? Math.round(total / headCount) : 0,
      topSpender,
      topSpenderAmount,
      currency: rows[0]?.currency,
    };
  });
}
