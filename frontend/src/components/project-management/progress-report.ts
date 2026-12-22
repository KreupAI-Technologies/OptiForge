/**
 * The progress report modal's figures, worked out from the daily progress
 * entries the page already loads. Nothing here is estimated: a figure with no
 * entries behind it is null or empty.
 */
export interface ProgressReportEntry {
  id: string;
  date: string;
  workPackage?: string;
  activity?: string;
  completionPercent?: number | string | null;
  laborDeployed?: number | string | null;
  hoursWorked?: number | string | null;
  issues?: string | null;
  photos?: number | string | null;
  safetyIncidents?: number | string | null;
  reportedBy?: string | null;
  status?: string;
}

export interface ProgressReport {
  /** Mean of each work package's latest completion %, null without entries. */
  overallProgress: number | null;
  packages: Array<{ name: string; percent: number; lastDate: string }>;
  last30: { entries: number; labour: number; hours: number; incidents: number; photos: number };
  /** Most recent entries first. */
  recent: Array<{ id: string; date: string; activity: string; reportedBy: string; status: string }>;
  issues: Array<{ id: string; date: string; workPackage: string; text: string }>;
  byStatus: Record<string, number>;
}

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const day = (d: string) => String(d ?? '').slice(0, 10);

export function progressReport(rows: ProgressReportEntry[], today: Date = new Date()): ProgressReport {
  const sorted = [...rows].sort((a, b) => day(b.date).localeCompare(day(a.date)));
  const latest = new Map<string, ProgressReportEntry>();
  for (const r of sorted) {
    const key = (r.workPackage || r.activity || '').trim() || 'General';
    if (!latest.has(key) && r.completionPercent != null && r.completionPercent !== '') latest.set(key, r);
  }
  const packages = [...latest.entries()]
    .map(([name, r]) => ({ name, percent: Math.max(0, Math.min(100, num(r.completionPercent))), lastDate: day(r.date) }))
    .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''));
  const overallProgress = packages.length
    ? Math.round(packages.reduce((s, p) => s + p.percent, 0) / packages.length)
    : null;

  const since = new Date(today);
  since.setDate(since.getDate() - 30);
  const cutoff = since.toISOString().slice(0, 10);
  const window = sorted.filter((r) => day(r.date) >= cutoff);
  const last30 = {
    entries: window.length,
    labour: window.reduce((s, r) => s + num(r.laborDeployed), 0),
    hours: window.reduce((s, r) => s + num(r.hoursWorked), 0),
    incidents: window.reduce((s, r) => s + num(r.safetyIncidents), 0),
    photos: window.reduce((s, r) => s + num(r.photos), 0),
  };

  const byStatus: Record<string, number> = {};
  for (const r of rows) {
    const s = r.status || 'Draft';
    byStatus[s] = (byStatus[s] ?? 0) + 1;
  }

  return {
    overallProgress,
    packages,
    last30,
    recent: sorted.slice(0, 6).map((r) => ({
      id: r.id,
      date: day(r.date),
      activity: r.activity || r.workPackage || 'Progress entry',
      reportedBy: r.reportedBy || '—',
      status: r.status || 'Draft',
    })),
    issues: sorted
      .filter((r) => (r.issues ?? '').trim())
      .slice(0, 5)
      .map((r) => ({ id: r.id, date: day(r.date), workPackage: r.workPackage || r.activity || '', text: String(r.issues).trim() })),
    byStatus,
  };
}

export interface PackageComparison {
  name: string;
  /** Latest recorded completion %. */
  actual: number;
  /** Completion % as recorded 7 days before the latest entry date (0 if none). */
  weekAgo: number;
  gain: number;
  status: 'Complete' | 'On Target' | 'Moving' | 'Stalled';
}

/**
 * Each work package's latest completion against the progress target set in
 * the KPIs, and how much it moved in the last 7 days.
 */
export function progressComparison(
  rows: ProgressReportEntry[],
  target: number | null,
  today: Date = new Date(),
): PackageComparison[] {
  const weekAgo = new Date(today);
  weekAgo.setDate(weekAgo.getDate() - 7);
  const cutoff = weekAgo.toISOString().slice(0, 10);
  const byPkg = new Map<string, ProgressReportEntry[]>();
  for (const r of rows) {
    if (r.completionPercent == null || r.completionPercent === '') continue;
    const key = (r.workPackage || r.activity || '').trim() || 'General';
    byPkg.set(key, [...(byPkg.get(key) ?? []), r]);
  }
  return [...byPkg.entries()]
    .map(([name, list]) => {
      const sorted = [...list].sort((a, b) => day(b.date).localeCompare(day(a.date)));
      const actual = Math.max(0, Math.min(100, num(sorted[0].completionPercent)));
      const before = sorted.find((r) => day(r.date) <= cutoff);
      const prior = before ? Math.max(0, Math.min(100, num(before.completionPercent))) : 0;
      const gain = actual - prior;
      const status: PackageComparison['status'] =
        actual >= 100 ? 'Complete' : target != null && actual >= target ? 'On Target' : gain > 0 ? 'Moving' : 'Stalled';
      return { name, actual, weekAgo: prior, gain, status };
    })
    .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''));
}
