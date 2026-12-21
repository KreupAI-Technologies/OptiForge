import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { AlertRule } from '../entities/alert-rule.entity';
import { SecurityAlert } from '../entities/security-alert.entity';
import {
  DETECTORS,
  DetectorDef,
  RuleOverrides,
  detectorByKey,
  effectiveRule,
  ruleProblems,
} from './security-detectors';

export interface AlertRuleView {
  key: string;
  name: string;
  description: string;
  category: string;
  enabled: boolean;
  severity: string;
  counted: boolean;
  threshold: number | null;
  windowMinutes: number | null;
  thresholdRange: { min: number; max: number } | null;
  notifyAdmins: boolean;
  notifyInApp: boolean;
  notifyEmails: string[];
  customised: boolean;
  alertsLast30Days: number;
  lastAlertAt: string | null;
}

export type AlertRuleInput = RuleOverrides;

/**
 * The company's security alert rules: the built-in detectors with the
 * company's overrides. Rules can be tuned and switched off, not invented,
 * because each one is code that watches real signals.
 */
@Injectable()
export class AlertRuleService {
  constructor(
    @InjectRepository(AlertRule) private readonly repository: Repository<AlertRule>,
    @InjectRepository(SecurityAlert) private readonly alerts: Repository<SecurityAlert>,
  ) {}

  private companyId(): string {
    const id = TenantContext.companyId();
    if (!id) throw new ForbiddenException('Pick a company first: alert rules belong to a company');
    return id;
  }

  async list(): Promise<AlertRuleView[]> {
    const companyId = this.companyId();
    const rows = await this.repository.find({ where: { companyId } });
    const stats = await this.alerts
      .createQueryBuilder('a')
      .select('a.type', 'type')
      .addSelect('COUNT(*)', 'n')
      .addSelect('MAX(a.createdAt)', 'last')
      .where('a.companyId = :companyId', { companyId })
      .andWhere('a.createdAt > :since', { since: new Date(Date.now() - 30 * 86_400_000) })
      .groupBy('a.type')
      .getRawMany<{ type: string; n: string; last: Date | string }>();
    return DETECTORS.map((def) =>
      this.view(
        def,
        rows.find((r) => r.detector === def.key),
        stats.find((s) => s.type === def.key),
      ),
    );
  }

  async update(key: string, input: AlertRuleInput, userId?: string): Promise<AlertRuleView> {
    const def = detectorByKey(key);
    if (!def) throw new NotFoundException(`No alert rule "${key}"`);
    const clean = pick(input ?? {});
    const problems = ruleProblems(def, clean);
    if (problems.length) throw new BadRequestException(problems.join('; '));
    const companyId = this.companyId();
    const row =
      (await this.repository.findOne({ where: { companyId, detector: key } })) ??
      this.repository.create({ companyId, detector: key });
    for (const [k, v] of Object.entries(clean)) (row as any)[k] = v;
    if (clean.notifyEmails)
      row.notifyEmails = [...new Set(clean.notifyEmails.map((e) => e.trim().toLowerCase()))];
    row.updatedBy = userId ?? null;
    await this.repository.save(row);
    return (await this.list()).find((r) => r.key === key)!;
  }

  /** Back to the rule's defaults. */
  async reset(key: string): Promise<AlertRuleView> {
    if (!detectorByKey(key)) throw new NotFoundException(`No alert rule "${key}"`);
    await this.repository.delete({ companyId: this.companyId(), detector: key });
    return (await this.list()).find((r) => r.key === key)!;
  }

  private view(
    def: DetectorDef,
    row: AlertRule | undefined,
    stat?: { n: string; last: Date | string },
  ): AlertRuleView {
    const rule = effectiveRule(def, row);
    return {
      key: def.key,
      name: def.name,
      description: def.description,
      category: def.category,
      enabled: rule.enabled,
      severity: rule.severity,
      counted: !!def.counted,
      threshold: rule.threshold,
      windowMinutes: rule.windowMinutes,
      thresholdRange: def.counted ? { min: def.counted.min, max: def.counted.max } : null,
      notifyAdmins: rule.notifyAdmins,
      notifyInApp: rule.notifyInApp,
      notifyEmails: rule.notifyEmails,
      customised: !!row,
      alertsLast30Days: Number(stat?.n ?? 0),
      lastAlertAt: stat?.last ? new Date(stat.last).toISOString() : null,
    };
  }
}

/** Only the fields a company may set; unknown keys are ignored. */
function pick(input: AlertRuleInput): AlertRuleInput {
  const out: AlertRuleInput = {};
  if (typeof input.enabled === 'boolean') out.enabled = input.enabled;
  if (typeof input.severity === 'string') out.severity = input.severity.toLowerCase();
  if (input.threshold !== undefined && input.threshold !== null)
    out.threshold = Number(input.threshold);
  if (input.windowMinutes !== undefined && input.windowMinutes !== null)
    out.windowMinutes = Number(input.windowMinutes);
  if (typeof input.notifyAdmins === 'boolean') out.notifyAdmins = input.notifyAdmins;
  if (typeof input.notifyInApp === 'boolean') out.notifyInApp = input.notifyInApp;
  if (Array.isArray(input.notifyEmails))
    out.notifyEmails = input.notifyEmails.map((e) => String(e).trim()).filter(Boolean);
  return out;
}
