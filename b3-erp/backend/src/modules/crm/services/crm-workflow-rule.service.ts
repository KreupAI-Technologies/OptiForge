import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { stampWonAt } from '../engines/conversion-report';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CrmWorkflowRule } from '../entities/crm-workflow-rule.entity';
import { Lead } from '../entities/lead.entity';
import { ActivityRecord } from '../entities/activity-record.entity';
import { EmailService } from '../../notifications/services/email.service';
import { CONDITION_OPERATORS } from '../engines/rule-conditions';
import {
  LeadEvent,
  WorkflowActionLike,
  evaluateConditions,
  fillTemplate,
  triggerFires,
} from '../engines/workflow-rule.engine';
import { escapeHtmlLines } from '../../../common/utils/html-escape';

export const WORKFLOW_ACTIONS = [
  'send_email',
  'create_task',
  'assign_user',
  'update_field',
  'add_tag',
];
export const WORKFLOW_TRIGGERS = ['record_created', 'record_updated', 'field_changed', 'manual'];
/** Lead fields an update_field action may set. */
export const UPDATABLE_LEAD_FIELDS = [
  'status',
  'rating',
  'leadSource',
  'campaign',
  'teamAssignment',
  'assignedTo',
  'probability',
  'industry',
];

export interface ActionOutcome {
  type: string;
  status: 'success' | 'failed' | 'skipped';
  message: string;
}

@Injectable()
export class CrmWorkflowRuleService {
  private readonly logger = new Logger(CrmWorkflowRuleService.name);

  constructor(
    @InjectRepository(CrmWorkflowRule)
    private readonly repo: Repository<CrmWorkflowRule>,
    @InjectRepository(Lead)
    private readonly leads: Repository<Lead>,
    @InjectRepository(ActivityRecord)
    private readonly activities: Repository<ActivityRecord>,
    private readonly email: EmailService,
  ) {}

  findAll() {
    return this.repo.find({ order: { createdAt: 'DESC' } });
  }

  async findOne(id: string) {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Workflow rule ${id} not found`);
    return row;
  }

  private validate(data: Partial<CrmWorkflowRule>) {
    if (data.trigger && !WORKFLOW_TRIGGERS.includes(data.trigger.type)) {
      throw new BadRequestException(`Trigger "${data.trigger.type}" is not supported`);
    }
    for (const c of data.conditions ?? []) {
      if (!c.field || !CONDITION_OPERATORS.includes(c.operator as any)) {
        throw new BadRequestException(
          `Condition on "${c.field}" has an unknown operator "${c.operator}"`,
        );
      }
    }
    for (const a of data.actions ?? []) {
      if (!WORKFLOW_ACTIONS.includes(a.type))
        throw new BadRequestException(`Action "${a.type}" is not supported`);
      if (a.type === 'update_field' && !UPDATABLE_LEAD_FIELDS.includes(a.config?.field)) {
        throw new BadRequestException(`Update Field can set: ${UPDATABLE_LEAD_FIELDS.join(', ')}`);
      }
    }
    if (data.status === 'active' && data.actions && data.actions.length === 0) {
      throw new BadRequestException('An active workflow needs at least one action');
    }
  }

  async create(data: Partial<CrmWorkflowRule>) {
    data.trigger ??= { type: 'record_created' };
    this.validate(data);
    return this.repo.save(this.repo.create(data));
  }

  async update(id: string, data: Partial<CrmWorkflowRule>) {
    const row = await this.findOne(id);
    this.validate({ ...row, ...data });
    Object.assign(row, data);
    return this.repo.save(row);
  }

  async remove(id: string) {
    await this.repo.remove(await this.findOne(id));
  }

  /** Dry run against a sample record: which conditions hold and what would happen. Nothing is written. */
  async test(id: string, record: Record<string, any>) {
    const rule = await this.findOne(id);
    const evaluation = evaluateConditions(record, rule.conditions);
    return {
      conditionsPassed: evaluation.passed,
      conditions: evaluation.results,
      actions: evaluation.passed
        ? rule.actions.map((a) => ({ type: a.type, wouldDo: this.describe(a, record) }))
        : [],
    };
  }

  /** Runs a rule now against one lead (manual run). */
  async runOnLead(id: string, leadId: string) {
    const rule = await this.findOne(id);
    const lead = await this.leads.findOne({ where: { id: leadId } });
    if (!lead) throw new NotFoundException(`Lead ${leadId} not found`);
    return this.execute(rule, lead);
  }

  /**
   * Called when a lead is created or updated: runs every active rule whose
   * trigger fires and whose conditions hold. Failures are recorded on the
   * rule and never block the lead save.
   */
  async onLeadEvent(lead: Lead, event: LeadEvent, changedFields: string[] = []) {
    let rules: CrmWorkflowRule[];
    try {
      rules = await this.repo.find({ where: { status: 'active' } });
    } catch (e) {
      this.logger.warn(`Could not load workflow rules: ${(e as Error).message}`);
      return;
    }
    for (const rule of rules) {
      if (!triggerFires(rule, event, changedFields)) continue;
      try {
        await this.execute(rule, lead);
      } catch (e) {
        this.logger.warn(`Workflow ${rule.id} failed for lead ${lead.id}: ${(e as Error).message}`);
      }
    }
  }

  private describe(action: WorkflowActionLike, record: Record<string, any>): string {
    const c = action.config ?? {};
    switch (action.type) {
      case 'send_email':
        return `Email "${fillTemplate(c.subject ?? '', record)}" to ${fillTemplate(c.to || '{{email}}', record) || '(no address)'}`;
      case 'create_task':
        return `Task "${fillTemplate(c.subject || 'Follow up with {{firstName}} {{lastName}}', record)}"`;
      case 'assign_user':
        return `Assign to ${c.user || '(nobody selected)'}`;
      case 'update_field':
        return `Set ${c.field} to "${c.value ?? ''}"`;
      case 'add_tag':
        return `Add tag "${c.tag ?? ''}"`;
      default:
        return action.type;
    }
  }

  private async execute(rule: CrmWorkflowRule, lead: Lead) {
    const evaluation = evaluateConditions(lead as any, rule.conditions);
    if (!evaluation.passed)
      return { ran: false, conditions: evaluation.results, outcomes: [] as ActionOutcome[] };

    const outcomes: ActionOutcome[] = [];
    let leadChanged = false;
    for (const action of rule.actions) {
      const c = action.config ?? {};
      try {
        switch (action.type) {
          case 'assign_user':
            if (!c.user) throw new Error('No user selected');
            lead.assignedTo = String(c.user);
            leadChanged = true;
            break;
          case 'update_field':
            if (!UPDATABLE_LEAD_FIELDS.includes(c.field))
              throw new Error(`Field ${c.field} cannot be set`);
            {
              const previousStatus = lead.status;
              (lead as any)[c.field] = c.field === 'probability' ? Number(c.value) : c.value;
              if (c.field === 'status') stampWonAt(lead, previousStatus);
            }
            leadChanged = true;
            break;
          case 'add_tag':
            if (!c.tag) throw new Error('No tag given');
            lead.tags = Array.from(new Set([...(lead.tags ?? []), String(c.tag)]));
            leadChanged = true;
            break;
          case 'create_task': {
            const due = new Date();
            due.setDate(due.getDate() + (Number(c.dueInDays) || 0));
            await this.activities.save(
              this.activities.create({
                type: 'task',
                subject: fillTemplate(
                  c.subject || 'Follow up with {{firstName}} {{lastName}}',
                  lead as any,
                ),
                status: 'todo',
                priority: 'medium',
                relatedType: 'lead',
                relatedId: lead.id,
                relatedTo: `${lead.firstName ?? ''} ${lead.lastName ?? ''}`.trim(),
                assignedTo: c.assignee || lead.assignedTo || null,
                dueDate: due,
                description: `Created by workflow "${rule.name}"`,
              } as Partial<ActivityRecord>),
            );
            break;
          }
          case 'send_email': {
            const to = fillTemplate(c.to || '{{email}}', lead as any).trim();
            if (!to) throw new Error('The lead has no email address');
            const subject = fillTemplate(c.subject || '', lead as any);
            const body = fillTemplate(c.body || '', lead as any);
            // The lead's values (often typed into a web form) are escaped in
            // the HTML part; the rule's own text keeps its line breaks.
            const html = escapeHtmlLines(body);
            const sent = await this.email.sendMail(to, subject, html, body);
            await this.activities.save(
              this.activities.create({
                type: 'email',
                subject,
                description: body,
                status: sent ? 'sent' : 'bounced',
                direction: 'sent',
                relatedType: 'lead',
                relatedId: lead.id,
                relatedTo: `${lead.firstName ?? ''} ${lead.lastName ?? ''}`.trim(),
                contactName: to,
                completedAt: new Date(),
              } as Partial<ActivityRecord>),
            );
            if (!sent) throw new Error(`Mail server did not accept the email to ${to}`);
            break;
          }
          default:
            throw new Error(`Action ${action.type} is not supported`);
        }
        outcomes.push({
          type: action.type,
          status: 'success',
          message: this.describe(action, lead as any),
        });
      } catch (e) {
        outcomes.push({ type: action.type, status: 'failed', message: (e as Error).message });
      }
    }
    if (leadChanged) await this.leads.save(lead);

    const failed = outcomes.filter((o) => o.status === 'failed');
    rule.runCount = (rule.runCount ?? 0) + 1;
    rule.failureCount = (rule.failureCount ?? 0) + (failed.length ? 1 : 0);
    rule.lastRun = new Date();
    rule.lastError = failed.length ? failed.map((f) => `${f.type}: ${f.message}`).join('; ') : null;
    await this.repo.update(rule.id, {
      runCount: rule.runCount,
      failureCount: rule.failureCount,
      lastRun: rule.lastRun,
      lastError: rule.lastError,
    });
    return { ran: true, conditions: evaluation.results, outcomes };
  }
}
