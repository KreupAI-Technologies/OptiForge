import { CostEstimateStatus } from '../entities/cost-estimate.entity';
import { WinLossStatus } from '../entities/estimate-analytics.entity';

/** What the customer decided on an estimate that was sent to them. */
export interface OutcomeInput {
  status: WinLossStatus;
  reason?: string;
  competitorName?: string;
  competitorPrice?: number;
  actualAmount?: number;
  decisionDate?: string;
  lessonsLearned?: string[];
}

export const OUTCOMES = [
  WinLossStatus.WON,
  WinLossStatus.LOST,
  WinLossStatus.NO_BID,
  WinLossStatus.WITHDRAWN,
];

/** Estimates whose outcome can be recorded: approved ones, and ones already decided (to correct). */
export const OUTCOME_FROM = [CostEstimateStatus.APPROVED, CostEstimateStatus.CONVERTED];

/** Why an outcome can't be recorded as given, or null. */
export function outcomeProblem(input: Partial<OutcomeInput> | undefined): string | null {
  if (!input || !OUTCOMES.includes(input.status as WinLossStatus)) {
    return `Give the outcome: ${OUTCOMES.join(', ')}`;
  }
  if (input.status === WinLossStatus.LOST && !input.reason?.trim()) {
    return 'Give the reason the bid was lost';
  }
  for (const [label, v] of [
    ['competitor price', input.competitorPrice],
    ['order value', input.actualAmount],
  ] as const) {
    if (v !== undefined && v !== null && !(Number(v) >= 0))
      return `The ${label} must be a positive amount`;
  }
  if (input.decisionDate && Number.isNaN(new Date(input.decisionDate).getTime())) {
    return 'Give the decision date as YYYY-MM-DD';
  }
  return null;
}

/** A won estimate becomes an order; any other outcome leaves (or puts) it back at Approved. */
export function estimateStatusAfter(outcome: WinLossStatus): CostEstimateStatus {
  return outcome === WinLossStatus.WON ? CostEstimateStatus.CONVERTED : CostEstimateStatus.APPROVED;
}

/** How far our price was above (+) or below (-) the competitor's, in percent. */
export function priceVariancePct(ours: number, competitor?: number | null): number | null {
  const c = Number(competitor);
  if (!(c > 0) || !(ours > 0)) return null;
  return Math.round(((ours - c) / c) * 10000) / 100;
}
