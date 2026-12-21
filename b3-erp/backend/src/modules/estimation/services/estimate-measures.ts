/**
 * Estimation analytics measured from real records instead of snapshot tables:
 * accuracy = an estimate against the finished project's actual cost
 * (project financials), estimator performance = each estimator's estimates,
 * recorded customer outcomes, approval turnaround and quoted margin.
 */

export interface EstimateFacts {
  id: string;
  estimateNumber: string;
  estimateType?: string;
  createdBy?: string | null;
  createdAt: Date | string;
  approvedAt?: Date | string | null;
  materialCost: number;
  laborCost: number;
  overheadCost: number;
  /** Equipment + subcontractor: kept out of the three tracked cost heads. */
  otherCost: number;
  totalCost: number;
}

export interface ActualCost {
  material: number;
  labour: number;
  overhead: number;
}

export interface AccuracyRow {
  estimateId: string;
  estimateNumber: string;
  estimateType: string;
  estimatorName: string;
  estimateDate: string;
  projectName: string | null;
  /** When the project finished (its end date, else when it was last updated). */
  completedDate: string | null;
  estimatedTotal: number;
  actualTotal: number;
  materialVariancePct: number | null;
  laborVariancePct: number | null;
  overheadVariancePct: number | null;
  totalVariancePct: number | null;
  accuracyScore: number | null;
}

const round = (n: number) => Math.round(n * 100) / 100;

/** (actual - estimated) / estimated in percent; null when nothing was estimated. */
export function variancePct(estimated: number, actual: number): number | null {
  const e = Number(estimated) || 0;
  if (e <= 0) return null;
  return round((((Number(actual) || 0) - e) / e) * 100);
}

/** 100 when the total was spot on, falling one point per percent off either way. */
export function accuracyScore(totalVariancePct: number | null): number | null {
  return totalVariancePct === null ? null : round(Math.max(0, 100 - Math.abs(totalVariancePct)));
}

export function accuracyRow(
  e: EstimateFacts,
  actual: ActualCost,
  project?: { name?: string | null; completedAt?: Date | string | null },
): AccuracyRow {
  const actualTotal = actual.material + actual.labour + actual.overhead;
  // Equipment and subcontract lines have no separate actual: compare like with like.
  const comparable = (Number(e.totalCost) || 0) - (Number(e.otherCost) || 0);
  const total = variancePct(comparable, actualTotal);
  return {
    estimateId: e.id,
    estimateNumber: e.estimateNumber,
    estimateType: e.estimateType || 'Unspecified',
    estimatorName: e.createdBy || 'Unknown',
    estimateDate: new Date(e.createdAt).toISOString(),
    projectName: project?.name ?? null,
    completedDate: project?.completedAt ? new Date(project.completedAt).toISOString() : null,
    estimatedTotal: round(comparable),
    actualTotal: round(actualTotal),
    materialVariancePct: variancePct(e.materialCost, actual.material),
    laborVariancePct: variancePct(e.laborCost, actual.labour),
    overheadVariancePct: variancePct(e.overheadCost, actual.overhead),
    totalVariancePct: total,
    accuracyScore: accuracyScore(total),
  };
}

const mean = (values: (number | null)[]) => {
  const v = values.filter((x): x is number => x !== null);
  return v.length ? round(v.reduce((s, x) => s + x, 0) / v.length) : 0;
};

function groupBy<T>(rows: T[], key: (r: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const r of rows) m.set(key(r), [...(m.get(key(r)) ?? []), r]);
  return m;
}

export function summariseAccuracy(rows: AccuracyRow[]) {
  return {
    measured: rows.length,
    averageAccuracy: mean(rows.map((r) => r.accuracyScore)),
    averageMaterialVariance: mean(rows.map((r) => r.materialVariancePct)),
    averageLaborVariance: mean(rows.map((r) => r.laborVariancePct)),
    averageOverheadVariance: mean(rows.map((r) => r.overheadVariancePct)),
    averageTotalVariance: mean(rows.map((r) => r.totalVariancePct)),
    byCategory: [...groupBy(rows, (r) => r.estimateType)].map(([category, rs]) => ({
      category,
      averageVariance: mean(rs.map((r) => r.totalVariancePct)),
      count: rs.length,
    })),
    byEstimator: [...groupBy(rows, (r) => r.estimatorName)].map(([estimatorName, rs]) => ({
      estimatorName,
      averageAccuracy: mean(rs.map((r) => r.accuracyScore)),
      count: rs.length,
    })),
    trend: [...groupBy(rows, (r) => r.estimateDate.slice(0, 7))]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, rs]) => ({
        month,
        averageAccuracy: mean(rs.map((r) => r.accuracyScore)),
        count: rs.length,
      })),
    rows,
  };
}

export interface OutcomeFacts {
  estimateId: string;
  status: string;
  estimatedAmount: number;
  actualAmount?: number | null;
}

export interface EstimatorPerformanceRow {
  estimatorId: string;
  estimatorName: string;
  year: number;
  month: number | null;
  totalEstimates: number;
  wonEstimates: number;
  lostEstimates: number;
  winRate: number;
  totalEstimatedValue: number;
  totalWonValue: number;
  averageAccuracy: number | null;
  averageMargin: number | null;
  averageTurnaroundDays: number | null;
}

const DAY = 86_400_000;

/**
 * One row per estimator (the estimate's creator) over the estimates given.
 * Win rate = recorded Won / (Won + Lost); turnaround = created -> approved;
 * margin = quoted margin on the estimate's price; accuracy where measured.
 */
export function estimatorPerformance(
  estimates: EstimateFacts[],
  outcomes: Map<string, OutcomeFacts>,
  accuracy: Map<string, number | null>,
  margins: Map<string, number>,
  period: { year: number; month: number | null },
): EstimatorPerformanceRow[] {
  return [...groupBy(estimates, (e) => e.createdBy || 'Unknown')]
    .map(([name, es]) => {
      const outs = es.map((e) => outcomes.get(e.id)).filter((o): o is OutcomeFacts => !!o);
      const won = outs.filter((o) => o.status === 'Won');
      const lost = outs.filter((o) => o.status === 'Lost');
      const turnaround = es
        .filter((e) => e.approvedAt)
        .map(
          (e) => (new Date(e.approvedAt as Date).getTime() - new Date(e.createdAt).getTime()) / DAY,
        )
        .filter((d) => d >= 0);
      const acc = es
        .map((e) => accuracy.get(e.id))
        .filter((a): a is number => typeof a === 'number');
      const mar = es
        .map((e) => margins.get(e.id))
        .filter((m): m is number => typeof m === 'number');
      return {
        estimatorId: name,
        estimatorName: name,
        year: period.year,
        month: period.month,
        totalEstimates: es.length,
        wonEstimates: won.length,
        lostEstimates: lost.length,
        winRate:
          won.length + lost.length ? round((won.length / (won.length + lost.length)) * 100) : 0,
        totalEstimatedValue: round(es.reduce((s, e) => s + (Number(e.totalCost) || 0), 0)),
        totalWonValue: round(
          won.reduce((s, o) => s + (Number(o.actualAmount) || Number(o.estimatedAmount) || 0), 0),
        ),
        averageAccuracy: acc.length ? mean(acc) : null,
        averageMargin: mar.length ? mean(mar) : null,
        averageTurnaroundDays: turnaround.length
          ? round(turnaround.reduce((s, d) => s + d, 0) / turnaround.length)
          : null,
      };
    })
    .sort((a, b) => b.winRate - a.winRate || b.totalEstimates - a.totalEstimates);
}
