/**
 * Disruption scenario impact model (production resilience, GAP-23).
 *
 * Deterministic and explainable: every figure comes from the scenario's own
 * parameters. Each parameter has a role, given in its `impact` field or
 * inferred from its name and unit:
 *   - impact:     % of capacity, supply or revenue lost (e.g. Supply Reduction)
 *   - available:  % still available (e.g. Material Availability); loss = 100 - value
 *   - duration:   how long the disruption lasts (e.g. Duration, Repair Time),
 *                 in days unless the unit says hours, weeks or months
 *   - mitigating: % of the loss covered (e.g. Insurance Coverage, Data Recovery)
 *   - exposure:   revenue (currency) exposed per day of disruption
 *   - info:       recorded, not used (counts such as Affected Machines)
 *
 * Financial impact = exposure/day x days x impact% x (1 - mitigating%).
 * Without an exposure parameter the financial impact stays unknown (null).
 * Severity comes from the impact share weighted by duration (a month or
 * more counts in full).
 */
import type { ImpactSeverity, ScenarioPlanning } from '../entities/scenario-planning.entity';

export type ParameterRole =
  | 'impact'
  | 'available'
  | 'duration'
  | 'mitigating'
  | 'exposure'
  | 'info';

export interface ScenarioParameterInput {
  name: string;
  baseValue?: number;
  scenarioValue: number;
  unit?: string;
  impact?: string;
}

export interface ScenarioAssessment {
  impactAnalysis: ScenarioPlanning['impactAnalysis'];
  severity: ImpactSeverity;
  estimatedFinancialImpact: number | null;
  estimatedRecoveryDays: number | null;
  impactPercent: number;
}

const ROLES: ParameterRole[] = [
  'impact',
  'available',
  'duration',
  'mitigating',
  'exposure',
  'info',
];

export function parameterRole(p: ScenarioParameterInput): ParameterRole {
  if (p.impact && (ROLES as string[]).includes(p.impact)) return p.impact as ParameterRole;
  const name = (p.name ?? '').toLowerCase();
  const unit = (p.unit ?? '').toLowerCase();
  if (/day|week|month|hour/.test(unit) || /duration|repair time|recovery time|downtime/.test(name))
    return 'duration';
  if (/coverage|recovery|backup/.test(name) && unit === '%') return 'mitigating';
  if (/availab/.test(name) && unit === '%') return 'available';
  if (/currency|usd|inr|eur|\$|₹/.test(unit) || /revenue|exposure/.test(name)) return 'exposure';
  if (unit === '%') return 'impact';
  return 'info';
}

const n = (v: unknown) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};
/** A duration parameter's value in days, from its unit (days when none is given). */
export function durationInDays(value: number, unit?: string): number {
  const u = (unit ?? '').trim().toLowerCase();
  if (/^(h|hr|hrs|hour|hours)$/.test(u)) return value / 24;
  if (/^(w|wk|wks|week|weeks)$/.test(u)) return value * 7;
  if (/^(mo|mon|month|months)$/.test(u)) return value * 30;
  return value;
}
const clampPct = (v: number) => Math.max(0, Math.min(100, v));
const round2 = (v: number) => Math.round(v * 100) / 100;

export function severityFor(impactPercent: number, durationDays: number | null): ImpactSeverity {
  const weight = durationDays == null ? 1 : Math.min(1, Math.max(durationDays, 0) / 30);
  const score = impactPercent * weight;
  if (score >= 75) return 'catastrophic';
  if (score >= 50) return 'severe';
  if (score >= 25) return 'significant';
  if (score >= 10) return 'moderate';
  return 'minimal';
}

export function assessScenario(
  parameters: ScenarioParameterInput[] | null | undefined,
): ScenarioAssessment {
  const params = Array.isArray(parameters) ? parameters : [];
  let impactPercent = 0;
  let durationDays: number | null = null;
  let mitigatingPercent = 0;
  let exposurePerDay: number | null = null;
  const rows: ScenarioPlanning['impactAnalysis'] = [];

  for (const p of params) {
    const role = parameterRole(p);
    const value = n(p.scenarioValue);
    if (role === 'impact' || role === 'available') {
      const lost = clampPct(role === 'available' ? 100 - value : value);
      impactPercent = Math.max(impactPercent, lost);
      rows.push({
        area: p.name,
        metric: role === 'available' ? '% unavailable' : '% lost',
        baselineValue: 0,
        projectedValue: lost,
        variance: lost,
        financialImpact: 0,
      });
    } else if (role === 'duration') {
      durationDays = Math.max(durationDays ?? 0, durationInDays(value, p.unit));
    } else if (role === 'mitigating') {
      mitigatingPercent = Math.max(mitigatingPercent, clampPct(value));
    } else if (role === 'exposure') {
      exposurePerDay = (exposurePerDay ?? 0) + Math.max(0, value);
    }
  }

  let financial: number | null = null;
  if (exposurePerDay != null) {
    const days = durationDays ?? 1;
    const gross = exposurePerDay * days;
    financial = round2(gross * (impactPercent / 100) * (1 - mitigatingPercent / 100));
    rows.push({
      area: 'Revenue',
      metric: 'currency',
      baselineValue: round2(gross),
      projectedValue: round2(gross - financial),
      variance: gross ? round2((-financial / gross) * 100) : 0,
      financialImpact: financial,
    });
    // Spread the loss over the impact rows in proportion to their share.
    const impactRows = rows.filter((r) => r.metric !== 'currency');
    const total = impactRows.reduce((s, r) => s + r.projectedValue, 0);
    for (const r of impactRows)
      r.financialImpact = total ? round2((financial * r.projectedValue) / total) : 0;
  }

  return {
    impactAnalysis: rows,
    severity: severityFor(impactPercent, durationDays),
    estimatedFinancialImpact: financial,
    estimatedRecoveryDays: durationDays == null ? null : Math.ceil(durationDays),
    impactPercent,
  };
}
