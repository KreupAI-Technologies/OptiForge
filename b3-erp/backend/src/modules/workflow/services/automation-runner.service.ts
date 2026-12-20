import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { AutomationRule } from '../entities/automation-rule.entity';
import { AutomationRun } from '../entities/automation-run.entity';
import { User, UserStatus } from '../../it-admin/entities/user.entity';
import { NotificationService } from './notification.service';
import { findUsersInRoles } from './role-members';
import { AutomationAction, conditionsHold, render, ruleStats } from './automation-engine';
import { runAsCompany } from '../../../common/tenancy/tenant-context';

interface WorkflowEvent {
  type: string;
  payload: unknown;
  companyId: string | null;
}

/**
 * Runs Workflow > Automation rules: on every workflow event, the company's
 * active rules for that event whose conditions hold send their notifications
 * and emails; Run on a rule does the same with an empty event. Each run is
 * stored and the rule's counters are recomputed from the stored runs.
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
      this.logger.error(`Automation for ${event.type} failed: ${(e as Error).message}`);
    }
  }

  /** Run now: conditions are not checked, placeholders render empty. */
  async runNow(rule: AutomationRule): Promise<AutomationRun> {
    return this.execute(rule, {}, 'manual', null);
  }

  async history(companyId: string, ruleId: string, limit = 50): Promise<AutomationRun[]> {
    return this.runs.find({ where: { companyId, ruleId }, order: { createdAt: 'DESC' }, take: Math.min(Math.max(limit, 1), 200) });
  }

  private async execute(rule: AutomationRule, payload: unknown, trigger: 'event' | 'manual', eventType: string | null): Promise<AutomationRun> {
    const started = Date.now();
    let status = 'completed';
    let delivered = 0;
    const notes: string[] = [];
    try {
      const actions = (Array.isArray(rule.actions) ? rule.actions : []) as unknown as AutomationAction[];
      for (const action of actions) {
        const userIds = await this.recipients(rule.companyId, action);
        if (!userIds.length) {
          notes.push(`${action.type}: nobody holds ${(action.roles ?? []).join(', ') || 'the chosen roles'}`);
          continue;
        }
        const title = render(action.title, payload);
        const message = render(action.message, payload);
        if (action.type === 'email') {
          const rows = await this.users.find({ where: { id: In(userIds), companyId: rule.companyId }, select: ['id', 'email'] });
          const emails = rows.map((u) => u.email).filter((e): e is string => !!e);
          if (emails.length) await this.notifications.sendEmail(emails, title, message, { ruleId: rule.id });
          delivered += emails.length;
          notes.push(`email to ${emails.length}`);
        } else {
          await this.notifications.notifyUsers(userIds, {
            title,
            message,
            priority: rule.priority === 'critical' ? 'urgent' : rule.priority === 'high' ? 'high' : 'normal',
            data: { ruleId: rule.id, eventType },
          });
          delivered += userIds.length;
          notes.push(`notified ${userIds.length}`);
        }
      }
      if (!delivered) status = 'no_recipients';
    } catch (e) {
      status = 'failed';
      notes.push((e as Error).message);
    }
    const run = await this.runs.save(
      this.runs.create({
        companyId: rule.companyId,
        ruleId: rule.id,
        trigger,
        eventType,
        status,
        delivered,
        detail: notes.join('; ').slice(0, 2000) || null,
        durationMs: Date.now() - started,
      }),
    );
    await this.refreshCounters(rule, run.createdAt);
    return run;
  }

  /** Active company users named on the action plus active holders of its roles. */
  private async recipients(companyId: string, action: AutomationAction): Promise<string[]> {
    const byRole = await findUsersInRoles(this.dataSource, action.roles ?? [], companyId);
    const named = (action.users ?? []).filter(Boolean);
    const direct = named.length
      ? (await this.users.find({ where: { id: In(named), companyId, status: UserStatus.ACTIVE }, select: ['id'] })).map((u) => u.id)
      : [];
    return [...new Set([...byRole, ...direct])];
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
    const stats = ruleStats({ total, completed: Number(raw?.completed ?? 0), avgMs: raw?.avgMs == null ? null : Number(raw.avgMs) });
    await this.rules.update(
      { id: rule.id, companyId: rule.companyId },
      { executionCount: total, successRate: stats.successRate, avgExecutionTime: stats.avgExecutionTime as string, lastRun: at.toISOString() },
    );
  }
}
