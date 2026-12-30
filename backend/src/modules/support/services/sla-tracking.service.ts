import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SupportSlaSetting } from '../entities/support-sla-setting.entity';
import { SupportEscalationRule } from '../entities/support-escalation-rule.entity';

/**
 * Support desk SLA engine, driven by the company's SLA settings
 * (support_sla_settings, edited on Support > SLA > Settings): response and
 * resolution targets per priority, business hours, escalation thresholds
 * (percent of the resolution time) and who each level goes to. Without saved
 * settings the defaults below (the ones the settings page starts from) apply.
 * Active escalation rules (support_escalation_rules, Support > Automation >
 * Escalation) take precedence per level: who it goes to and, when the rule
 * gives a percent threshold, when it fires.
 */
export type SlaPriorityCode = 'P0' | 'P1' | 'P2' | 'P3';
export type TicketSlaState = 'on_track' | 'at_risk' | 'breached' | 'met' | 'paused';

export interface SlaConfig {
  priority: SlaPriorityCode;
  responseTime: number;
  responseUnit: 'minutes' | 'hours' | 'days';
  resolutionTime: number;
  resolutionUnit: 'minutes' | 'hours' | 'days';
  escalationLevel1: number;
  escalationLevel2: number;
  escalationLevel3: number;
  businessHoursOnly: boolean;
}

export interface BusinessDay {
  day: string;
  enabled: boolean;
  startTime: string;
  endTime: string;
}

export const DEFAULT_SLA_CONFIGS: SlaConfig[] = [
  {
    priority: 'P0',
    responseTime: 15,
    responseUnit: 'minutes',
    resolutionTime: 4,
    resolutionUnit: 'hours',
    escalationLevel1: 50,
    escalationLevel2: 75,
    escalationLevel3: 90,
    businessHoursOnly: false,
  },
  {
    priority: 'P1',
    responseTime: 1,
    responseUnit: 'hours',
    resolutionTime: 8,
    resolutionUnit: 'hours',
    escalationLevel1: 50,
    escalationLevel2: 75,
    escalationLevel3: 90,
    businessHoursOnly: false,
  },
  {
    priority: 'P2',
    responseTime: 4,
    responseUnit: 'hours',
    resolutionTime: 24,
    resolutionUnit: 'hours',
    escalationLevel1: 50,
    escalationLevel2: 75,
    escalationLevel3: 90,
    businessHoursOnly: true,
  },
  {
    priority: 'P3',
    responseTime: 24,
    responseUnit: 'hours',
    resolutionTime: 5,
    resolutionUnit: 'days',
    escalationLevel1: 50,
    escalationLevel2: 75,
    escalationLevel3: 90,
    businessHoursOnly: true,
  },
];

export const DEFAULT_BUSINESS_HOURS: BusinessDay[] = [
  { day: 'Sunday', enabled: false, startTime: '09:00', endTime: '13:00' },
  { day: 'Monday', enabled: true, startTime: '09:00', endTime: '18:00' },
  { day: 'Tuesday', enabled: true, startTime: '09:00', endTime: '18:00' },
  { day: 'Wednesday', enabled: true, startTime: '09:00', endTime: '18:00' },
  { day: 'Thursday', enabled: true, startTime: '09:00', endTime: '18:00' },
  { day: 'Friday', enabled: true, startTime: '09:00', endTime: '18:00' },
  { day: 'Saturday', enabled: false, startTime: '09:00', endTime: '13:00' },
];

const DEFAULT_ESCALATE_TO = ['Team lead', 'Support manager', 'Head of support'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Ticket priority -> SLA priority code. */
export const PRIORITY_CODE: Record<string, SlaPriorityCode> = {
  urgent: 'P0',
  critical: 'P0',
  high: 'P1',
  medium: 'P2',
  low: 'P3',
};

const toMinutes = (n: number, unit: string) =>
  n * (unit === 'days' ? 1440 : unit === 'hours' ? 60 : 1);
const hm = (s: string) => {
  const [h, m] = String(s || '00:00')
    .split(':')
    .map(Number);
  return (h || 0) * 60 + (m || 0);
};

export interface ResolvedSla {
  code: SlaPriorityCode;
  responseMinutes: number;
  resolutionMinutes: number;
  businessHoursOnly: boolean;
  /** Escalation steps: level, share of the resolution time, who it goes to. */
  steps: Array<{ level: number; atPercent: number; escalateTo: string; ruleId?: string }>;
  businessHours: BusinessDay[];
}

/** start + minutes, counting only the enabled business hours when asked. */
export function addBusinessMinutes(
  start: Date,
  minutes: number,
  hours: BusinessDay[] | null,
): Date {
  if (!hours) return new Date(start.getTime() + minutes * 60_000);
  const byDay = DAYS.map((d) => hours.find((h) => h.day === d));
  if (!byDay.some((d) => d?.enabled)) return new Date(start.getTime() + minutes * 60_000);
  const d = new Date(start);
  d.setSeconds(0, 0);
  let left = minutes;
  for (let guard = 0; guard < 4000 && left > 0; guard++) {
    const cfg = byDay[d.getDay()];
    const mins = d.getHours() * 60 + d.getMinutes();
    if (!cfg?.enabled || mins >= hm(cfg.endTime)) {
      d.setDate(d.getDate() + 1);
      d.setHours(0, 0, 0, 0);
      continue;
    }
    if (mins < hm(cfg.startTime)) {
      d.setHours(0, hm(cfg.startTime), 0, 0);
      continue;
    }
    const available = hm(cfg.endTime) - mins;
    if (left <= available) {
      d.setTime(d.getTime() + left * 60_000);
      left = 0;
    } else {
      left -= available;
      d.setTime(d.getTime() + available * 60_000);
    }
  }
  return d;
}

/** Minutes between two instants, counting only the enabled business hours when given. */
export function businessMinutesBetween(from: Date, to: Date, hours: BusinessDay[] | null): number {
  const a = new Date(from).getTime();
  const b = new Date(to).getTime();
  if (b <= a) return 0;
  const byDay = hours ? DAYS.map((d) => hours.find((h) => h.day === d)) : [];
  if (!hours || !byDay.some((d) => d?.enabled)) return (b - a) / 60_000;
  let total = 0;
  const day = new Date(a);
  day.setHours(0, 0, 0, 0);
  for (let guard = 0; guard < 4000 && day.getTime() < b; guard++) {
    const cfg = byDay[day.getDay()];
    if (cfg?.enabled) {
      const open = new Date(day);
      open.setHours(0, hm(cfg.startTime), 0, 0);
      const close = new Date(day);
      close.setHours(0, hm(cfg.endTime), 0, 0);
      const s = Math.max(a, open.getTime());
      const e = Math.min(b, close.getTime());
      if (e > s) total += (e - s) / 60_000;
    }
    day.setDate(day.getDate() + 1);
  }
  return total;
}

/** A rule's threshold as a percent; text such as "15m without first response" is not one. */
export function thresholdPercent(threshold: unknown): number | null {
  const m = /^\s*(\d+(?:\.\d+)?)\s*%?\s*$/.exec(String(threshold ?? ''));
  const n = m ? Number(m[1]) : NaN;
  return n > 0 && n <= 100 ? n : null;
}

type EscalationRule = { level: number; escalateTo: string; active?: boolean };

@Injectable()
export class SLATrackingService {
  constructor(
    @InjectRepository(SupportSlaSetting) private readonly settings: Repository<SupportSlaSetting>,
    @InjectRepository(SupportEscalationRule)
    private readonly escalationRules?: Repository<SupportEscalationRule>,
  ) {}

  /** Active escalation rules, lowest level first. */
  private async activeEscalationRules(): Promise<SupportEscalationRule[]> {
    if (!this.escalationRules) return [];
    return this.escalationRules.find({
      where: { active: true },
      order: { level: 'ASC', createdAt: 'ASC' },
    });
  }

  /** Count a firing of an escalation rule. */
  async recordRuleExecution(ruleId: string) {
    if (this.escalationRules)
      await this.escalationRules.increment({ id: ruleId }, 'executionCount', 1);
  }

  /** The company's SLA settings, falling back to the defaults. */
  async settingsFor() {
    const row = await this.settings.findOne({ where: {}, order: { updatedAt: 'DESC' } });
    const configs = (row?.slaConfigs as unknown as SlaConfig[])?.length
      ? (row!.slaConfigs as unknown as SlaConfig[])
      : DEFAULT_SLA_CONFIGS;
    const hours = (row?.businessHours as unknown as BusinessDay[])?.length
      ? (row!.businessHours as unknown as BusinessDay[])
      : DEFAULT_BUSINESS_HOURS;
    // Inactive rules are kept: an explicitly switched-off level does not escalate at all,
    // while a level with no rule falls back to the default recipient.
    const rules = (row?.escalationRules as unknown as EscalationRule[]) ?? [];
    return { configs, hours, rules, saved: !!row };
  }

  async resolve(priority: string): Promise<ResolvedSla> {
    const [{ configs, hours, rules }, tableRules] = await Promise.all([
      this.settingsFor(),
      this.activeEscalationRules(),
    ]);
    const code = PRIORITY_CODE[priority] ?? 'P2';
    const c =
      configs.find((x) => x.priority === code) ??
      DEFAULT_SLA_CONFIGS.find((x) => x.priority === code)!;
    // Settings rules are kept even when switched off (an inactive level does not escalate);
    // an active rule from the escalation-rules table takes precedence for its level.
    const rule = (level: number) => rules.find((r) => Number(r.level) === level);
    const ruleFor = (level: number) =>
      tableRules.find((r) => Number(r.level) === level && r.escalateTo);
    const to = (level: number) =>
      ruleFor(level)?.escalateTo ?? (rule(level)?.escalateTo || DEFAULT_ESCALATE_TO[level - 1]);
    const pct = (level: number, fallback: number) => {
      const t = thresholdPercent(ruleFor(level)?.trigger?.threshold);
      return t ?? Number(fallback);
    };
    return {
      code,
      responseMinutes: toMinutes(c.responseTime, c.responseUnit),
      resolutionMinutes: toMinutes(c.resolutionTime, c.resolutionUnit),
      businessHoursOnly: !!c.businessHoursOnly,
      steps: [c.escalationLevel1, c.escalationLevel2, c.escalationLevel3]
        .map((p, i) => ({
          level: i + 1,
          atPercent: pct(i + 1, p) / 100,
          escalateTo: to(i + 1),
          ruleId: ruleFor(i + 1)?.id,
        }))
        .filter((s) => s.atPercent > 0 && (!!s.ruleId || rule(s.level)?.active !== false)),
      businessHours: hours,
    };
  }

  dueDates(sla: ResolvedSla, from: Date) {
    const hours = sla.businessHoursOnly ? sla.businessHours : null;
    return {
      firstResponseDue: addBusinessMinutes(from, sla.responseMinutes, hours),
      resolutionDue: addBusinessMinutes(from, sla.resolutionMinutes, hours),
    };
  }

  /** Where a ticket stands against its resolution target. */
  state(
    t: {
      status: string;
      createdAt: Date;
      resolutionDue: Date | null;
      resolvedAt: Date | null;
      resolutionBreached: boolean;
    },
    now = new Date(),
  ): TicketSlaState {
    if (t.status === 'cancelled') return 'paused';
    if (!t.resolutionDue) return 'on_track';
    const due = new Date(t.resolutionDue).getTime();
    if (t.resolvedAt)
      return new Date(t.resolvedAt).getTime() <= due && !t.resolutionBreached ? 'met' : 'breached';
    if (t.resolutionBreached || now.getTime() > due) return 'breached';
    const start = new Date(t.createdAt).getTime();
    return (now.getTime() - start) / Math.max(1, due - start) >= 0.75 ? 'at_risk' : 'on_track';
  }

  /**
   * Share of the resolution window used at `now` (0..n), measured on the same
   * calendar the due date was set with: business minutes for priorities that
   * count business hours only, wall-clock minutes otherwise.
   */
  elapsedShare(
    t: { createdAt: Date; resolutionDue: Date | null },
    now = new Date(),
    sla?: Pick<ResolvedSla, 'businessHoursOnly' | 'businessHours'>,
  ) {
    if (!t.resolutionDue) return 0;
    const hours = sla?.businessHoursOnly ? sla.businessHours : null;
    const due = new Date(t.resolutionDue);
    if (now >= due)
      return Math.max(
        1,
        businessMinutesBetween(t.createdAt, now, hours) /
          Math.max(1, businessMinutesBetween(t.createdAt, due, hours)),
      );
    return (
      businessMinutesBetween(t.createdAt, now, hours) /
      Math.max(1, businessMinutesBetween(t.createdAt, due, hours))
    );
  }
}
