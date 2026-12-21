/**
 * Supplier compliance from records the company keeps: statutory and banking
 * details on the vendor master, ISO certification flags, approval, the
 * compliance records (requirement, status, due date) and regulatory
 * violations noted in vendor evaluations.
 */

const DAY = 86_400_000;
const DONE = new Set(['compliant']);

export interface VendorRow {
  id: string;
  name: string;
  gstNumber?: string | null;
  panNumber?: string | null;
  bankAccountNumber?: string | null;
  ifscCode?: string | null;
  isISO9001Certified?: boolean | null;
  isApproved?: boolean | null;
}

export interface RecordRow {
  id: string;
  supplierId?: string | null;
  requirement: string;
  status?: string | null;
  dueDate?: Date | string | null;
  updatedAt?: Date | string | null;
}

export interface EvaluationRow {
  id: string;
  evaluationNumber?: string | null;
  vendorId: string;
  vendorName?: string | null;
  evaluationDate?: Date | string | null;
  regulatoryViolations?: number | null;
}

const has = (v?: string | null) => !!v && v.trim() !== '';
const day = (v: Date | string | null | undefined) =>
  v ? new Date(v).toISOString().slice(0, 10) : '';

const CHECKS: Array<{ id: string; name: string; category: string; ok: (v: VendorRow) => boolean }> =
  [
    { id: 'gstin', name: 'GSTIN on file', category: 'Tax', ok: (v) => has(v.gstNumber) },
    { id: 'pan', name: 'PAN on file', category: 'Tax', ok: (v) => has(v.panNumber) },
    {
      id: 'bank',
      name: 'Bank account and IFSC on file',
      category: 'Payments',
      ok: (v) => has(v.bankAccountNumber) && has(v.ifscCode),
    },
    { id: 'approved', name: 'Vendor approved', category: 'Onboarding', ok: (v) => !!v.isApproved },
    {
      id: 'iso9001',
      name: 'ISO 9001 certified',
      category: 'Quality',
      ok: (v) => !!v.isISO9001Certified,
    },
  ];

export function vendorRequirements(vendors: VendorRow[]) {
  return CHECKS.map((c) => {
    const met = vendors.filter(c.ok).length;
    const total = vendors.length;
    return {
      id: c.id,
      name: c.name,
      category: c.category,
      met,
      total,
      missing: vendors
        .filter((v) => !c.ok(v))
        .map((v) => v.name)
        .slice(0, 50),
      status:
        total === 0
          ? 'pending'
          : met === total
            ? 'compliant'
            : met === 0
              ? 'non-compliant'
              : 'at-risk',
    };
  });
}

export function recordSummary(records: RecordRow[], today: Date) {
  const t = day(today);
  const open = records.filter((r) => !DONE.has(String(r.status ?? '').toLowerCase()));
  const overdue = open.filter((r) => r.dueDate && day(r.dueDate) < t);
  const upcoming = open
    .filter((r) => r.dueDate && day(r.dueDate) >= t)
    .sort((a, b) => day(a.dueDate).localeCompare(day(b.dueDate)));
  const in30 = upcoming.filter((r) => new Date(r.dueDate!).getTime() - today.getTime() <= 30 * DAY);
  const next = upcoming[0];
  return {
    total: records.length,
    compliant: records.length - open.length,
    open: open.length,
    overdue: overdue.length,
    dueIn30: in30.length,
    nextDue: next
      ? {
          requirement: next.requirement,
          dueDate: day(next.dueDate),
          daysLeft: Math.ceil(
            (new Date(day(next.dueDate)).getTime() - new Date(t).getTime()) / DAY,
          ),
        }
      : null,
  };
}

export interface Violation {
  id: string;
  date: string;
  category: string;
  severity: 'Critical' | 'High' | 'Medium' | 'Low';
  description: string;
  status: 'Open' | 'In Progress' | 'Resolved';
  dueDate: string;
}

export function violations(
  records: RecordRow[],
  evaluations: EvaluationRow[],
  vendorName: (id?: string | null) => string,
  today: Date,
): Violation[] {
  const t = day(today);
  const out: Violation[] = [];
  for (const r of records) {
    const st = String(r.status ?? '').toLowerCase();
    const overdue = !DONE.has(st) && r.dueDate && day(r.dueDate) < t;
    if (st !== 'non-compliant' && st !== 'expired' && !overdue) continue;
    const who = vendorName(r.supplierId);
    out.push({
      id: r.id,
      date: day(r.updatedAt),
      category: 'Compliance record',
      severity: st === 'non-compliant' ? 'High' : 'Medium',
      description: `${r.requirement}${who ? ` (${who})` : ''}: ${st === 'non-compliant' ? 'not met' : st === 'expired' ? 'expired' : 'past due'}`,
      status: st === 'in-progress' ? 'In Progress' : 'Open',
      dueDate: day(r.dueDate),
    });
  }
  // The latest evaluation per vendor that recorded regulatory violations.
  const latest = new Map<string, EvaluationRow>();
  for (const e of evaluations) {
    const cur = latest.get(e.vendorId);
    if (!cur || new Date(e.evaluationDate ?? 0) > new Date(cur.evaluationDate ?? 0))
      latest.set(e.vendorId, e);
  }
  for (const e of latest.values()) {
    const n = Number(e.regulatoryViolations) || 0;
    if (n <= 0) continue;
    out.push({
      id: e.id,
      date: day(e.evaluationDate),
      category: 'Regulatory',
      severity: n >= 3 ? 'Critical' : 'High',
      description:
        `${e.vendorName || vendorName(e.vendorId)}: ${n} regulatory violation${n === 1 ? '' : 's'} in evaluation ${e.evaluationNumber ?? ''}`.trim(),
      status: 'Open',
      dueDate: '',
    });
  }
  const rank = { Critical: 0, High: 1, Medium: 2, Low: 3 };
  return out.sort((a, b) => rank[a.severity] - rank[b.severity] || b.date.localeCompare(a.date));
}
