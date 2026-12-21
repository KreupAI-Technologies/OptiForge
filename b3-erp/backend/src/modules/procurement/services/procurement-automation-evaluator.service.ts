import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ProcurementAutomationRule } from '../entities/procurement-automation-rule.entity';
import { POStatus, PurchaseOrder } from '../entities/purchase-order.entity';
import {
  AutomationRunOutcome,
  ProcurementAutomationRun,
} from '../entities/procurement-automation-run.entity';
import { EmailService } from '../../notifications/services/email.service';
import { runAsCompany } from '../../../common/tenancy';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { RunOncePerSchedule } from '../../../common/jobs/run-once-per-schedule';

/** Orders still committing spend: sent to the vendor and not yet closed out. */
export const OPEN_PO_STATUSES: string[] = [
  POStatus.SUBMITTED,
  POStatus.APPROVED,
  POStatus.IN_PROGRESS,
  POStatus.PARTIALLY_RECEIVED,
];

export const SUPPORTED_TRIGGERS = ['threshold_breach', 'po_value_threshold', 'open_po_count'];

/**
 * ProcurementAutomationEvaluatorService — scheduled evaluation of automation rules.
 * Every 30 min it loads active rules and evaluates each as its own company, performs a bounded, defensive evaluation of
 * the rule's trigger + conditions (jsonb), and on a match executes the action:
 * emailing the recipients listed in the rule's actions jsonb via EmailService.
 * Scope is intentionally scheduled evaluation only — no deep domain-event hooks.
 * Every evaluation is recorded in procurement_automation_runs (the rule's log).
 */
@Injectable()
export class ProcurementAutomationEvaluatorService {
  private readonly logger = new Logger(ProcurementAutomationEvaluatorService.name);

  constructor(
    @InjectRepository(ProcurementAutomationRule)
    private readonly ruleRepo: Repository<ProcurementAutomationRule>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(ProcurementAutomationRun)
    private readonly runRepo: Repository<ProcurementAutomationRun>,
    private readonly emailService: EmailService,
  ) {}

  @Cron(CronExpression.EVERY_30_MINUTES)
  @RunOncePerSchedule('procurement.evaluateRules')
  async evaluateRules(): Promise<void> {
    let rules: ProcurementAutomationRule[];
    try {
      rules = await this.ruleRepo.find({ where: { isActive: true }, take: 200 });
    } catch (error) {
      this.logger.error(`Automation evaluator scan failed: ${error?.message}`);
      return;
    }

    if (rules.length === 0) return;
    this.logger.log(`Automation evaluator: evaluating ${rules.length} active rule(s)`);

    for (const rule of rules) {
      // A rule with no company would total every company's orders: never run it.
      if (!rule.companyId) continue;
      await runAsCompany(rule.companyId, 'procurement-automation', () => this.runRule(rule));
    }
  }

  private async runRule(rule: ProcurementAutomationRule): Promise<void> {
    await this.evaluateAndRecord(rule, 'schedule');
  }

  /**
   * Evaluates a rule now for the signed-in company without sending anything,
   * and records the result in the rule's log.
   */
  async test(ruleId: string): Promise<ProcurementAutomationRun> {
    const companyId = TenantContext.companyId();
    const rule = companyId
      ? await this.ruleRepo.findOne({ where: { id: ruleId, companyId } })
      : null;
    if (!rule) throw new NotFoundException(`Automation Rule with ID ${ruleId} not found`);
    return this.evaluateAndRecord(rule, 'test');
  }

  private async evaluateAndRecord(
    rule: ProcurementAutomationRule,
    mode: 'schedule' | 'test',
  ): Promise<ProcurementAutomationRun> {
    const startedAt = new Date();
    let outcome: AutomationRunOutcome = 'no_match';
    let summary: string | null = null;
    let error: string | null = null;
    let notified = 0;
    try {
      const result = await this.evaluateRule(rule);
      summary = result.summary || null;
      if (result.skipped) {
        outcome = 'skipped';
      } else if (result.matched) {
        outcome = 'matched';
        if (mode === 'schedule') notified = await this.executeAction(rule, result.summary);
        else summary = `${result.summary} (test: no alert sent)`;
      }
    } catch (err) {
      outcome = 'failed';
      error = err instanceof Error ? err.message : String(err);
      this.logger.error(`Automation rule ${rule.id} (${rule.name}) evaluation failed: ${error}`);
    }
    const run = this.runRepo.create({
      companyId: rule.companyId,
      ruleId: rule.id,
      mode,
      outcome,
      summary,
      error,
      notified,
      startedAt,
      durationMs: Date.now() - startedAt.getTime(),
    });
    try {
      await this.runRepo.save(run);
      if (mode === 'schedule') {
        rule.lastEvaluatedAt = startedAt;
        await this.ruleRepo.save(rule);
      }
    } catch (saveErr) {
      this.logger.warn(`Could not record run of rule ${rule.id}: ${(saveErr as Error)?.message}`);
    }
    return run;
  }

  /** The rule's log, newest first. */
  async runs(ruleId: string, limit = 100): Promise<ProcurementAutomationRun[]> {
    const companyId = TenantContext.companyId();
    if (!companyId) return [];
    return this.runRepo.find({
      where: { companyId, ruleId },
      order: { startedAt: 'DESC' },
      take: Math.min(Math.max(limit, 1), 500),
    });
  }

  /** Per-rule counts over the last `days` days, for the rules list. */
  async stats(days = 7): Promise<
    Array<{
      ruleId: string;
      runs: number;
      matched: number;
      failed: number;
      lastRunAt: string | null;
    }>
  > {
    const companyId = TenantContext.companyId();
    if (!companyId) return [];
    const rows = await this.runRepo
      .createQueryBuilder('r')
      .select('r.ruleId', 'ruleId')
      .addSelect('count(*)::int', 'runs')
      .addSelect(`count(*) FILTER (WHERE r.outcome = 'matched')::int`, 'matched')
      .addSelect(`count(*) FILTER (WHERE r.outcome = 'failed')::int`, 'failed')
      .addSelect('max(r.startedAt)', 'lastRunAt')
      .where('r.companyId = :companyId', { companyId })
      .andWhere(`r.mode = 'schedule'`)
      .andWhere(`r.startedAt >= now() - make_interval(days => :days)`, { days })
      .groupBy('r.ruleId')
      .getRawMany();
    return rows.map((r) => ({
      ruleId: r.ruleId,
      runs: Number(r.runs),
      matched: Number(r.matched),
      failed: Number(r.failed),
      lastRunAt: r.lastRunAt ? new Date(r.lastRunAt).toISOString() : null,
    }));
  }

  /**
   * Bounded, defensive evaluation. Supported triggers (extend as needed):
   *   - 'threshold_breach' / 'po_value_threshold': matches when open POs total
   *     exceeds conditions.amount (real, queryable).
   *   - 'open_po_count': matches when count of open POs >= conditions.count.
   *   - anything else: no-op (returns matched:false) — never fabricates a match.
   */
  private async evaluateRule(
    rule: ProcurementAutomationRule,
  ): Promise<{ matched: boolean; summary: string; skipped?: boolean }> {
    const conditions = this.asObject(rule.conditions);
    const trigger = (rule.trigger || '').toLowerCase();

    if (trigger === 'threshold_breach' || trigger === 'po_value_threshold') {
      const threshold = this.asNumber(conditions.amount ?? conditions.threshold);
      if (threshold === null)
        return { matched: false, skipped: true, summary: 'No amount set in the rule conditions.' };

      const raw = await this.poRepo
        .createQueryBuilder('po')
        .select('COALESCE(SUM(po.totalAmount), 0)', 'total')
        .where('po.status IN (:...statuses)', { statuses: OPEN_PO_STATUSES })
        .getRawOne();
      const total = Number(raw?.total ?? 0);
      if (total > threshold) {
        return {
          matched: true,
          summary: `Open purchase order value ${total} exceeded threshold ${threshold}.`,
        };
      }
      return {
        matched: false,
        summary: `Open purchase order value ${total} is within threshold ${threshold}.`,
      };
    }

    if (trigger === 'open_po_count') {
      const min = this.asNumber(conditions.count ?? conditions.min);
      if (min === null)
        return { matched: false, skipped: true, summary: 'No count set in the rule conditions.' };

      const count = await this.poRepo
        .createQueryBuilder('po')
        .where('po.status IN (:...statuses)', { statuses: OPEN_PO_STATUSES })
        .getCount();
      if (count >= min) {
        return {
          matched: true,
          summary: `Open purchase order count ${count} reached threshold ${min}.`,
        };
      }
      return {
        matched: false,
        summary: `Open purchase order count ${count} is below threshold ${min}.`,
      };
    }

    // Unknown trigger — do not fabricate a match.
    return {
      matched: false,
      skipped: true,
      summary: `Trigger "${rule.trigger}" is not evaluated automatically (supported: ${SUPPORTED_TRIGGERS.join(', ')}).`,
    };
  }

  /** Sends the rule's alert; returns how many recipients were emailed. */
  private async executeAction(rule: ProcurementAutomationRule, summary: string): Promise<number> {
    const actions = this.asObject(rule.actions);
    const recipients = this.resolveRecipients(actions);

    if (recipients.length === 0) {
      this.logger.warn(
        `Automation rule ${rule.id} (${rule.name}) matched but has no action recipients`,
      );
      return 0;
    }

    const subject = this.asString(actions.subject) || `Automation Alert: ${rule.name}`;
    const message =
      this.asString(actions.message) ||
      `Automation rule "${rule.name}" was triggered.\n\n${summary}`;
    const html = `
<!DOCTYPE html>
<html>
<body style="font-family: Arial, sans-serif; color:#333;">
  <h2>${this.htmlEscape(rule.name)}</h2>
  <p>${this.htmlEscape(message)}</p>
  <p style="color:#6b7280;font-size:12px;">Automated procurement alert from ERP System.</p>
</body>
</html>`;

    for (const to of recipients) {
      await this.emailService.sendMail(to, subject, html, message);
    }
    this.logger.log(
      `Automation rule "${rule.name}" fired; alerted ${recipients.length} recipient(s)`,
    );
    return recipients.length;
  }

  private resolveRecipients(actions: Record<string, any>): string[] {
    const raw = actions.recipients ?? actions.emails ?? actions.notify ?? actions.to;
    if (!raw) return [];
    if (Array.isArray(raw)) {
      return raw.map((r) => String(r).trim()).filter(Boolean);
    }
    if (typeof raw === 'string') {
      return raw
        .split(',')
        .map((r) => r.trim())
        .filter(Boolean);
    }
    return [];
  }

  private asObject(value: any): Record<string, any> {
    if (!value) return {};
    if (typeof value === 'object') return value;
    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value);
        return typeof parsed === 'object' && parsed ? parsed : {};
      } catch {
        return {};
      }
    }
    return {};
  }

  private asNumber(value: any): number | null {
    if (value === null || value === undefined || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  private asString(value: any): string | null {
    if (typeof value === 'string' && value.trim()) return value;
    return null;
  }

  private htmlEscape(value: string): string {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }
}
