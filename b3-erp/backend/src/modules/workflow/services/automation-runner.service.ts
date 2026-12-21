import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { AutomationRule } from '../entities/automation-rule.entity';
import { AutomationRun } from '../entities/automation-run.entity';
import { User, UserStatus } from '../../it-admin/entities/user.entity';
import { NotificationService } from '../../notifications/services/notification.service';
import { EmailService } from '../../notifications/services/email.service';
import { SmsService } from '../../notifications/services/sms.service';
import { findUsersInRoles } from './role-members';
import {
  AutomationAction,
  actionText,
  conditionsHold,
  ruleStats,
  splitAddresses,
} from './automation-engine';
import { runAsCompany } from '../../../common/tenancy/tenant-context';

interface WorkflowEvent {
  type: string;
  payload: unknown;
  companyId: string | null;
}

export interface DeliveryReport {
  delivered: string[];
  failed: Array<{ to: string; reason: string }>;
}

/**
 * The one event -> message engine. On every workflow event, the company's
 * active rules for that event whose conditions hold send their in-app
 * notifications, emails and SMS straight away; Run on a rule does the same
 * with an empty event. Each run is stored with who was reached and who was
 * not, and the rule's counters are recomputed from the stored runs.
 */
@Injectable()
export class AutomationRunnerService {
  private readonly logger = new Logger(AutomationRunnerService.name);

  constructor(
    @InjectRepository(AutomationRule) private readonly rules: Repository<AutomationRule>,
    @InjectRepository(AutomationRun) private readonly runs: Repository<AutomationRun>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly notifications: NotificationService,
    private readonly email: EmailService,
    private readonly sms: SmsService,
  ) {}

  @OnEvent('workflow.event', { async: true })
  async onWorkflowEvent(event: WorkflowEvent): Promise<void> {
    if (!event?.companyId || !event.type) return;
    const companyId = event.companyId;
    try {
      await runAsCompany(companyId, 'automation', async () => {
        const matching = await this.rules.find({
          where: { companyId, status: 'active', trigger: 'event', triggerDetails: event.type },
        });
        for (const rule of matching) {
          if (!conditionsHold(rule.conditions, event.payload)) continue;
          await this.execute(rule, event.payload, 'event', event.type);
        }
      });
    } catch (e) {
      // A messaging problem must never break the business action that raised the event.
      this.logger.error(`Automation for ${event.type} failed: ${(e as Error).message}`);
    }
  }

  /** Run now: conditions are not checked, placeholders render empty. */
  async runNow(rule: AutomationRule): Promise<{ run: AutomationRun; report: DeliveryReport }> {
    return this.execute(rule, {}, 'manual', null);
  }

  async history(companyId: string, ruleId: string, limit = 50): Promise<AutomationRun[]> {
    return this.runs.find({
      where: { companyId, ruleId },
      order: { createdAt: 'DESC' },
      take: Math.min(Math.max(limit, 1), 200),
    });
  }

  private async execute(
    rule: AutomationRule,
    payload: unknown,
    trigger: 'event' | 'manual',
    eventType: string | null,
  ): Promise<{ run: AutomationRun; report: DeliveryReport }> {
    const started = Date.now();
    const report: DeliveryReport = { delivered: [], failed: [] };
    let status = 'completed';
    try {
      const actions = (Array.isArray(rule.actions)
        ? rule.actions
        : []) as unknown as AutomationAction[];
      for (const action of actions) await this.deliver(rule, action, payload, eventType, report);
      if (!report.delivered.length) status = report.failed.length ? 'failed' : 'no_recipients';
    } catch (e) {
      status = 'failed';
      report.failed.push({ to: '-', reason: (e as Error).message });
    }
    const run = await this.runs.save(
      this.runs.create({
        companyId: rule.companyId,
        ruleId: rule.id,
        trigger,
        eventType,
        status,
        delivered: report.delivered.length,
        detail: describe(report).slice(0, 2000) || null,
        durationMs: Date.now() - started,
      }),
    );
    await this.refreshCounters(rule, run.createdAt);
    return { run, report };
  }

  private async deliver(
    rule: AutomationRule,
    action: AutomationAction,
    payload: unknown,
    eventType: string | null,
    report: DeliveryReport,
  ): Promise<void> {
    const { title, text } = actionText(action, payload);
    const addresses = splitAddresses(action.to);
    const users = await this.recipients(rule.companyId, action, report);
    if (action.type === 'notify') {
      for (const u of users) {
        try {
          await this.notifications.createNotification({
            userId: u.id,
            type: 'rule',
            title,
            message: text,
            priority:
              rule.priority === 'critical' ? 'urgent' : rule.priority === 'high' ? 'high' : 'info',
            metadata: { ruleId: rule.id, eventType },
          });
          report.delivered.push(u.username || u.email);
        } catch (e) {
          report.failed.push({ to: u.username || u.id, reason: (e as Error).message });
        }
      }
    } else if (action.type === 'email') {
      const to = [
        ...new Set([
          ...addresses.emails,
          ...users
            .map((u) => u.email)
            .filter(Boolean)
            .map((e) => e.toLowerCase()),
        ]),
      ];
      const html = `<p>${escapeHtml(text).replace(/\n/g, '<br>')}</p>`;
      for (const addr of to) {
        if (await this.email.sendMail(addr, title, html, text)) report.delivered.push(addr);
        else report.failed.push({ to: addr, reason: 'Mail server refused the message' });
      }
      for (const u of users.filter((x) => !x.email))
        report.failed.push({ to: u.username, reason: 'User has no email address' });
      for (const p of addresses.phones)
        report.failed.push({ to: p, reason: 'Email action: phone numbers are not used' });
    } else {
      const to = [
        ...new Set([...addresses.phones, ...users.map((u) => u.phoneNumber).filter(Boolean)]),
      ];
      for (const phone of to) {
        try {
          await this.sms.send(phone, `${title}\n${text}`.slice(0, 600));
          report.delivered.push(phone);
        } catch (e) {
          report.failed.push({ to: phone, reason: (e as Error).message });
        }
      }
      for (const u of users.filter((x) => !x.phoneNumber))
        report.failed.push({ to: u.username, reason: 'User has no phone number' });
      for (const m of addresses.emails)
        report.failed.push({ to: m, reason: 'SMS action: email addresses are not used' });
    }
  }

  /**
   * Active company users for an action: holders of its roles, plus its users
   * by id or username; a "user" that matches nobody is tried as a role code.
   */
  private async recipients(
    companyId: string,
    action: AutomationAction,
    report: DeliveryReport,
  ): Promise<User[]> {
    const refs = [...new Set((action.users ?? []).map((r) => String(r).trim()).filter(Boolean))];
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const ids = refs.filter((r) => uuid.test(r));
    const direct = refs.length
      ? await this.users.find({
          where: [
            ...(ids.length ? [{ id: In(ids), companyId, status: UserStatus.ACTIVE }] : []),
            { username: In(refs), companyId, status: UserStatus.ACTIVE },
          ],
        })
      : [];
    const found = new Set(direct.flatMap((u) => [u.id, u.username]));
    const roleRefs = [...(action.roles ?? []), ...refs.filter((r) => !found.has(r))];
    const holderIds: string[] = [];
    for (const role of [...new Set(roleRefs.map((r) => String(r).trim()).filter(Boolean))]) {
      const holders = await findUsersInRoles(this.dataSource, [role], companyId);
      if (holders.length) holderIds.push(...holders);
      else
        report.failed.push({
          to: role,
          reason: refs.includes(role)
            ? 'No such user or role in this company'
            : 'Nobody holds this role',
        });
    }
    const extra = holderIds.length
      ? await this.users.find({
          where: { id: In([...new Set(holderIds)]), companyId, status: UserStatus.ACTIVE },
        })
      : [];
    const all = new Map<string, User>();
    [...direct, ...extra].forEach((u) => all.set(u.id, u));
    return [...all.values()];
  }

  private async refreshCounters(rule: AutomationRule, at: Date): Promise<void> {
    const raw = await this.runs
      .createQueryBuilder('r')
      .select('COUNT(*)', 'total')
      .addSelect(`COUNT(*) FILTER (WHERE r.status = 'completed')`, 'completed')
      .addSelect('AVG(r.durationMs)', 'avgMs')
      .where('r.companyId = :c AND r.ruleId = :id', { c: rule.companyId, id: rule.id })
      .getRawOne<{ total: string; completed: string; avgMs: string | null }>();
    const total = Number(raw?.total ?? 0);
    const stats = ruleStats({
      total,
      completed: Number(raw?.completed ?? 0),
      avgMs: raw?.avgMs == null ? null : Number(raw.avgMs),
    });
    await this.rules.update(
      { id: rule.id, companyId: rule.companyId },
      {
        executionCount: total,
        successRate: stats.successRate,
        avgExecutionTime: stats.avgExecutionTime as string,
        lastRun: at.toISOString(),
      },
    );
  }
}

/** "Sent to a, b. Not reached: c (reason)". */
export function describe(report: DeliveryReport): string {
  const ok = report.delivered.length ? `Sent to ${report.delivered.join(', ')}.` : 'Nothing sent.';
  const bad = report.failed.map((f) => `${f.to} (${f.reason})`).join('; ');
  return bad ? `${ok} Not reached: ${bad}` : ok;
}

function escapeHtml(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
}
