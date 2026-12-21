import type { SrPriority } from '../entities/service-request-record.entity';
import type { SlaEscalationStep } from '../entities/sla-policy.entity';

/** Hours to respond / resolve when the company has no SLA policy for a priority. */
export const DEFAULT_SLA: Record<SrPriority, { response: number; resolution: number }> = {
  critical: { response: 2, resolution: 6 },
  high: { response: 4, resolution: 24 },
  medium: { response: 8, resolution: 48 },
  low: { response: 24, resolution: 72 },
};

/** Escalate at 75% of the resolution time (level 1) and at the breach (level 2). */
export const DEFAULT_ESCALATION: SlaEscalationStep[] = [
  { level: 1, atPercent: 0.75, notifyTo: 'Service supervisor' },
  { level: 2, atPercent: 1, notifyTo: 'Service manager' },
];

/** Working day used when a policy counts business hours: Mon-Sat, 09:00-18:00. */
export const BUSINESS_START = 9;
export const BUSINESS_END = 18;

const isWorkingDay = (d: Date) => d.getDay() !== 0;

/** start + hours, counting only business hours when asked. */
export function addSlaHours(start: Date, hours: number, businessHours: boolean): Date {
  if (!businessHours) return new Date(start.getTime() + hours * 3_600_000);
  let left = hours * 60; // minutes
  const d = new Date(start);
  d.setSeconds(0, 0);
  // Move to the next working minute.
  const normalise = () => {
    for (;;) {
      if (!isWorkingDay(d) || d.getHours() >= BUSINESS_END) {
        d.setDate(d.getDate() + 1);
        d.setHours(BUSINESS_START, 0, 0, 0);
        continue;
      }
      if (d.getHours() < BUSINESS_START) d.setHours(BUSINESS_START, 0, 0, 0);
      return;
    }
  };
  normalise();
  while (left > 0) {
    const endOfDay = new Date(d);
    endOfDay.setHours(BUSINESS_END, 0, 0, 0);
    const available = (endOfDay.getTime() - d.getTime()) / 60_000;
    if (left <= available) {
      d.setTime(d.getTime() + left * 60_000);
      left = 0;
    } else {
      left -= available;
      d.setTime(endOfDay.getTime());
      normalise();
    }
  }
  return d;
}

export type SlaState = 'on_track' | 'at_risk' | 'breached' | 'met' | 'paused';

/**
 * Where a request stands against its resolution SLA: met / breached once
 * resolved; while open, breached past the due time, at risk past 75% of it.
 */
export function slaState(
  r: {
    status: string;
    createdAt: Date;
    slaResolutionDue: Date | null;
    completedAt: Date | null;
    slaBreached: boolean;
  },
  now = new Date(),
): SlaState {
  if (r.status === 'cancelled') return 'paused';
  if (!r.slaResolutionDue) return 'on_track';
  const due = new Date(r.slaResolutionDue).getTime();
  if (r.completedAt)
    return new Date(r.completedAt).getTime() <= due && !r.slaBreached ? 'met' : 'breached';
  if (r.slaBreached || now.getTime() > due) return 'breached';
  const start = new Date(r.createdAt).getTime();
  const share = (now.getTime() - start) / Math.max(1, due - start);
  return share >= 0.75 ? 'at_risk' : 'on_track';
}
