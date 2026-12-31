import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { companyOr } from '../../../common/tenancy/tenant-context';
import { PrismaService } from '../../prisma/prisma.service';
import { EmailService } from '../../notifications/services/email.service';
import { SupportAgent } from '../entities/support-agent.entity';
import { SupportAssignmentRule } from '../entities/support-assignment-rule.entity';
import { SupportAssignmentSettings } from '../entities/support-assignment-settings.entity';
import { SupportAutomationRule } from '../entities/support-automation-rule.entity';
import { SupportTicketCategory } from '../entities/support-ticket-category.entity';
import { SupportResponseTemplate } from '../entities/support-response-template.entity';
import { SupportAutomationRun } from '../entities/support-automation-run.entity';
import { ResolvedSla } from './sla-tracking.service';
import { SupportDeskService } from './support-desk.service';

export interface RuleCondition {
  field: string;
  operator: string;
  value: string;
}

export interface ConditionResult extends RuleCondition {
  actual: string;
  passed: boolean;
}

export interface ActionResult {
  type: string;
  description: string;
  ok: boolean;
  message?: string;
}

import {
  canonicalTicketStatus,
  isOpenTicketStatus,
  OPEN_TICKET_STATUS_VALUES,
} from './ticket-status';

/** Ticket fields a rule can test, keyed by the normalised field name. */
type TicketFacts = Record<string, string | string[]>;

const esc = (s: unknown) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
const norm = (s: string | null | undefined) =>
  String(s ?? '')
    .trim()
    .toLowerCase();
const FIELD_ALIASES: Record<string, string> = {
  priority: 'priority',
  status: 'status',
  channel: 'channel',
  type: 'ticketType',
  tickettype: 'ticketType',
  category: 'category',
  subject: 'subject',
  description: 'description',
  tag: 'tags',
  tags: 'tags',
  customer: 'customerName',
  customername: 'customerName',
  team: 'team',
  assignedteam: 'team',
  escalationlevel: 'escalationLevel',
  'timeused%': 'timeUsed',
  timeused: 'timeUsed',
  hourssincecreated: 'hoursSinceCreated',
  hoursinstatus: 'hoursInStatus',
};

/** Facts that grow with time; a rule that waits needs a condition on one of them. */
const CLOCK_FACTS = ['timeUsed', 'hoursSinceCreated', 'hoursInStatus'];
/** Triggers the server checks every few minutes instead of when somebody changes a ticket. */
export const CLOCK_TRIGGERS = ['SLA Threshold', 'Time-based'];

type RuleTrigger = SupportAutomationRule['trigger'] | null | undefined;

/** The facts a rule waits on. */
export const clocksOf = (trigger: RuleTrigger): string[] =>
  CLOCK_FACTS.filter((f) => (trigger?.criteria ?? []).some((c) => factKey(c.field) === f));

/**
 * Whether a rule can run without a person: conditions described in text only
 * cannot be checked, and a rule that waits needs something to wait for.
 */
export function runsByItself(trigger: RuleTrigger): boolean {
  if (CLOCK_TRIGGERS.includes(trigger?.type ?? '')) return clocksOf(trigger).length > 0;
  return !!trigger?.criteria?.length || !trigger?.conditions?.length;
}

/** Lookups shared by the tickets of one pass. */
interface Known {
  categories?: Map<string, string>;
  slas?: Map<string, ResolvedSla>;
  since?: Map<string, Date>;
}

/** Field name a rule uses ("Ticket Type", "category") to the fact key. */
export function factKey(field: string): string | undefined {
  return FIELD_ALIASES[norm(field).replace(/[\s_-]/g, '')];
}

const skillWords = (s: string) =>
  norm(s)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2)
    .map((w) => w.replace(/s$/, ''));

/**
 * Whether a skill covers one of the wanted categories or tags: every word of
 * the shorter one is in the other ("Blast Chillers" covers "Blast Chillers &
 * Refrigeration", "Combi Oven Diagnostics" covers "Combi Ovens").
 */
export function coversAny(skill: string, wanted: string[]): boolean {
  const have = skillWords(skill);
  return wanted.some((w) => {
    const want = skillWords(w);
    if (!have.length || !want.length) return norm(skill) !== '' && norm(skill) === norm(w);
    const [short, long] = have.length <= want.length ? [have, want] : [want, have];
    return short.every((x) => long.includes(x));
  });
}

/**
 * Fills the {{placeholders}} of a template from what the ticket holds. One the
 * ticket cannot answer becomes a blank for the agent, such as [engineer name].
 */
export function fillPlaceholders(text: string, values: Record<string, string | null | undefined>) {
  const key = (s: string) => s.replace(/[\s_-]/g, '').toLowerCase();
  const known = new Map(Object.entries(values).map(([k, v]) => [key(k), v]));
  return text.replace(/\{\{\s*([\w\s-]+?)\s*\}\}/g, (_all, name: string) => {
    const value = known.get(key(name));
    if (value) return value;
    return `[${name
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .replace(/[_-]+/g, ' ')
      .toLowerCase()}]`;
  });
}

/** Whether one condition holds for the ticket's facts; comparisons ignore case. */
export function evaluateCondition(c: RuleCondition, facts: TicketFacts): ConditionResult {
  const key = factKey(c.field);
  const raw = key ? facts[key] : undefined;
  const values = Array.isArray(raw) ? raw.map(norm) : [norm(raw as string)];
  const actual = Array.isArray(raw) ? raw.join(', ') : String(raw ?? '');
  const op = norm(c.operator).replace(/[\s-]+/g, '_');
  const want = norm(c.value);
  const list = want
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  let passed = false;
  if (!key) passed = false;
  else if (op === 'equals' || op === 'is' || op === '=') passed = values.some((v) => v === want);
  else if (op === 'not_equals' || op === 'is_not' || op === '!=')
    passed = values.every((v) => v !== want);
  else if (op === 'contains') passed = values.some((v) => v.includes(want));
  else if (op === 'not_contains') passed = values.every((v) => !v.includes(want));
  else if (op === 'in') passed = values.some((v) => list.includes(v));
  else if (op === 'starts_with') passed = values.some((v) => v.startsWith(want));
  else if (op === 'greater_than' || op === 'at_least') {
    const n = parseFloat(want);
    passed = values.some((v) => v !== '' && (op === 'at_least' ? Number(v) >= n : Number(v) > n));
  }
  return { ...c, actual, passed };
}

/**
 * Runs support automation: assignment rules pick an agent for new tickets,
 * automation rules check their conditions against a ticket and apply their
 * actions (assign, escalate, status, priority, tags, notes, e-mail). Every
 * rule can be tested against a ticket without changing anything.
 */
@Injectable()
export class SupportAutomationEngineService {
  private readonly logger = new Logger(SupportAutomationEngineService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly desk: SupportDeskService,
    private readonly email: EmailService,
    @InjectRepository(SupportAutomationRule)
    private readonly rules: Repository<SupportAutomationRule>,
    @InjectRepository(SupportAssignmentRule)
    private readonly assignmentRules: Repository<SupportAssignmentRule>,
    @InjectRepository(SupportAssignmentSettings)
    private readonly settingsRepo: Repository<SupportAssignmentSettings>,
    @InjectRepository(SupportAgent) private readonly agents: Repository<SupportAgent>,
    @InjectRepository(SupportTicketCategory)
    private readonly categories: Repository<SupportTicketCategory>,
    @InjectRepository(SupportResponseTemplate)
    private readonly templates: Repository<SupportResponseTemplate>,
    @InjectRepository(SupportAutomationRun)
    private readonly runs: Repository<SupportAutomationRun>,
  ) {}

  // ─── Settings ────────────────────────────────────────────────────────────

  async getSettings(): Promise<SupportAssignmentSettings> {
    const companyId = companyOr(undefined, 'company-1');
    const found = await this.settingsRepo.findOne({ where: { companyId } });
    return (
      found ??
      this.settingsRepo.create({
        companyId,
        autoAssignEnabled: true,
        notifyAgentOnAssign: true,
        maxTicketsPerAgent: 15,
        loadBalancingThreshold: 80,
      })
    );
  }

  async saveSettings(data: Partial<SupportAssignmentSettings>): Promise<SupportAssignmentSettings> {
    const current = await this.getSettings();
    Object.assign(current, {
      autoAssignEnabled: data.autoAssignEnabled ?? current.autoAssignEnabled,
      notifyAgentOnAssign: data.notifyAgentOnAssign ?? current.notifyAgentOnAssign,
      maxTicketsPerAgent: data.maxTicketsPerAgent ?? current.maxTicketsPerAgent,
      loadBalancingThreshold: data.loadBalancingThreshold ?? current.loadBalancingThreshold,
    });
    return this.settingsRepo.save(current);
  }

  // ─── Facts ───────────────────────────────────────────────────────────────

  private async ticket(ticketId: string) {
    const t = await this.prisma.supportTicket.findFirst({
      where: { id: ticketId, isActive: true },
    });
    if (!t) throw new NotFoundException(`Ticket ${ticketId} not found`);
    return t as any;
  }

  private async facts(t: any, now = new Date(), known: Known = {}): Promise<TicketFacts> {
    const category = !t.categoryId
      ? ''
      : (known.categories?.get(t.categoryId) ??
        (await this.categories.findOne({ where: { id: t.categoryId } }))?.name);
    const since = known.since ?? (await this.desk.statusSince([t]));
    const hours = (from: Date) =>
      String(Math.floor(((now.getTime() - new Date(from).getTime()) / 3_600_000) * 10) / 10);
    return {
      priority: t.priority ?? '',
      status: t.status ?? '',
      channel: t.channel ?? '',
      ticketType: t.ticketType ?? '',
      category: category ?? '',
      subject: t.subject ?? '',
      description: t.description ?? '',
      tags: Array.isArray(t.tags) ? t.tags : [],
      customerName: t.customerName ?? '',
      team: t.assignedTeam ?? '',
      escalationLevel: String(t.escalationLevel ?? 0),
      timeUsed: String(await this.desk.timeUsedPercent(t, now, known.slas)),
      hoursSinceCreated: hours(t.createdAt),
      hoursInStatus: hours(since.get(t.id) ?? t.createdAt),
    };
  }

  /** Open tickets per agent. */
  private async loads(): Promise<Map<string, number>> {
    const rows = await this.prisma.supportTicket.groupBy({
      by: ['assignedAgentId'],
      where: {
        isActive: true,
        status: { in: OPEN_TICKET_STATUS_VALUES },
        assignedAgentId: { not: null },
      },
      _count: { _all: true },
    } as any);
    return new Map(
      (rows as any[]).map((r) => [r.assignedAgentId as string, r._count._all as number]),
    );
  }

  // ─── Assignment rules ────────────────────────────────────────────────────

  /**
   * The agent an assignment rule would give the ticket to, with the reason.
   * Candidates are the agents of the rule's team (or the agent it names),
   * not offline and below the per-agent ticket cap.
   */
  async pickAgent(
    rule: SupportAssignmentRule,
    t: any,
    facts: TicketFacts,
    settings: SupportAssignmentSettings,
  ) {
    if (rule.assignmentLogic === 'Manual')
      return { agent: null as SupportAgent | null, reason: 'Manual: left for a person to assign' };
    const all = await this.agents.find();
    const target = norm(rule.assignTo);
    let pool =
      target && target !== 'any'
        ? all.filter(
            (a) => norm(a.team) === target || norm(a.name) === target || a.id === rule.assignTo,
          )
        : all;
    if (!pool.length) return { agent: null, reason: `No agents in "${rule.assignTo}"` };
    const load = await this.loads();
    const cap = settings.maxTicketsPerAgent || Number.MAX_SAFE_INTEGER;
    pool = pool.filter((a) => norm(a.status) !== 'offline' && (load.get(a.id) ?? 0) < cap);
    if (!pool.length)
      return { agent: null, reason: 'Every candidate is offline or at the ticket cap' };
    const byLoad = (xs: SupportAgent[]) =>
      [...xs].sort(
        (a, b) => (load.get(a.id) ?? 0) - (load.get(b.id) ?? 0) || a.name.localeCompare(b.name),
      );

    switch (rule.assignmentLogic) {
      case 'Round Robin': {
        const ordered = [...pool].sort((a, b) => a.name.localeCompare(b.name));
        return {
          agent: ordered[(rule.matchedTickets ?? 0) % ordered.length],
          reason: 'Round robin',
        };
      }
      case 'Skill-based': {
        const wanted = [facts.category as string, ...((facts.tags as string[]) ?? [])]
          .map(norm)
          .filter(Boolean);
        const skilled = pool.filter((a) =>
          [...(a.skills ?? []), ...(a.specializations ?? [])].some((s) => coversAny(s, wanted)),
        );
        if (!skilled.length)
          return {
            agent: null,
            reason: `Nobody has the skill (${wanted.join(', ') || 'no category or tags'})`,
          };
        return { agent: byLoad(skilled)[0], reason: 'Skill match, least loaded' };
      }
      case 'Availability': {
        const available = pool.filter((a) => ['available', 'online'].includes(norm(a.status)));
        if (!available.length) return { agent: null, reason: 'No agent is available' };
        return { agent: byLoad(available)[0], reason: 'Available, least loaded' };
      }
      default: {
        // Load Balancing: prefer agents under the threshold share of the cap.
        const limit = (cap * (settings.loadBalancingThreshold || 100)) / 100;
        const under = pool.filter((a) => (load.get(a.id) ?? 0) < limit);
        return { agent: byLoad(under.length ? under : pool)[0], reason: 'Least loaded' };
      }
    }
  }

  async testAssignmentRule(ruleId: string, ticketId: string) {
    const rule = await this.assignmentRules.findOne({ where: { id: ruleId } });
    if (!rule) throw new NotFoundException(`Assignment rule ${ruleId} not found`);
    const t = await this.ticket(ticketId);
    const facts = await this.facts(t);
    const conditions = (rule.conditions ?? []).map((c) => evaluateCondition(c, facts));
    const matched = conditions.every((c) => c.passed);
    const pick = matched ? await this.pickAgent(rule, t, facts, await this.getSettings()) : null;
    return {
      ticketNumber: t.ticketNumber,
      matched,
      conditions,
      agent: pick?.agent
        ? { id: pick.agent.id, name: pick.agent.name, team: pick.agent.team }
        : null,
      reason: pick?.reason ?? 'Conditions not met',
    };
  }

  /** Assigns an unassigned ticket by the first matching active assignment rule. */
  async autoAssign(ticketId: string) {
    const settings = await this.getSettings();
    if (!settings.autoAssignEnabled) return null;
    const t = await this.ticket(ticketId);
    if (t.assignedAgentId || !isOpenTicketStatus(t.status)) return null;
    const facts = await this.facts(t);
    const rules = await this.assignmentRules.find({
      where: { active: true },
      order: { priority: 'ASC' },
    });
    for (const rule of rules) {
      if (!(rule.conditions ?? []).every((c) => evaluateCondition(c, facts).passed)) continue;
      const { agent } = await this.pickAgent(rule, t, facts, settings);
      if (!agent) continue;
      await this.desk.assign(t.id, agent.id);
      const seconds = Math.max(
        0,
        Math.round((Date.now() - new Date(t.createdAt).getTime()) / 1000),
      );
      const prev = Number(String(rule.avgAssignmentTime ?? '').replace(/[^\d.]/g, '')) || 0;
      const n = rule.matchedTickets ?? 0;
      rule.avgAssignmentTime = `${Math.round((prev * n + seconds) / (n + 1))}s`;
      rule.matchedTickets = n + 1;
      await this.assignmentRules.save(rule);
      if (settings.notifyAgentOnAssign && agent.email) {
        await this.email.sendMail(
          agent.email,
          `[${t.ticketNumber}] assigned to you: ${t.subject}`,
          `<p>${esc(t.ticketNumber)} (${esc(t.priority)}) was assigned to you by the rule "${esc(rule.name)}".</p><p>${esc(t.subject)}</p>`,
        );
      }
      return { ruleId: rule.id, agentId: agent.id };
    }
    return null;
  }

  // ─── Automation rules ────────────────────────────────────────────────────

  private async rule(ruleId: string) {
    const r = await this.rules.findOne({ where: { id: ruleId } });
    if (!r) throw new NotFoundException(`Automation rule ${ruleId} not found`);
    return r;
  }

  private describe(a: { type: string; details?: string; value?: string }) {
    return [a.type, a.value, a.details].filter(Boolean).join(': ');
  }

  /** Dry run: which conditions hold and what the rule would do. */
  async testRule(ruleId: string, ticketId: string, now = new Date()) {
    const rule = await this.rule(ruleId);
    const t = await this.ticket(ticketId);
    const facts = await this.facts(t, now);
    const conditions = (rule.trigger?.criteria ?? []).map((c) => evaluateCondition(c, facts));
    const matched = conditions.every((c) => c.passed);
    return {
      ticketNumber: t.ticketNumber,
      matched,
      conditions,
      actions: (rule.actions ?? []).map((a) => ({
        type: a.type,
        description: this.describe(a),
        ok: matched,
        message: matched ? 'Would apply' : 'Skipped: conditions not met',
      })),
    };
  }

  /** Applies the rule's actions to the ticket when its conditions hold. */
  async runRule(ruleId: string, ticketId: string, opts: { force?: boolean; now?: Date } = {}) {
    const rule = await this.rule(ruleId);
    if (!rule.active && !opts.force) throw new BadRequestException(`Rule ${rule.name} is paused`);
    const test = await this.testRule(ruleId, ticketId, opts.now);
    if (!test.matched) return { ...test, applied: false };
    const results: ActionResult[] = [];
    for (const a of rule.actions ?? []) {
      try {
        results.push({
          type: a.type,
          description: this.describe(a),
          ok: true,
          message: await this.apply(a, ticketId, rule.name),
        });
      } catch (e) {
        results.push({
          type: a.type,
          description: this.describe(a),
          ok: false,
          message: e instanceof Error ? e.message : String(e),
        });
      }
    }
    const ok = results.every((r) => r.ok);
    const n = rule.executionCount ?? 0;
    rule.successRate =
      Math.round((((Number(rule.successRate) || 0) * n + (ok ? 100 : 0)) / (n + 1)) * 100) / 100;
    rule.executionCount = n + 1;
    rule.lastExecuted = new Date();
    await this.rules.save(rule);
    return { ...test, applied: true, actions: results };
  }

  private async apply(
    a: { type: string; details?: string; value?: string },
    ticketId: string,
    ruleName: string,
  ): Promise<string> {
    const value = (a.value ?? '').trim();
    const t = await this.ticket(ticketId);
    switch (a.type) {
      case 'Assign': {
        const all = await this.agents.find();
        const agent = all.find((x) => x.id === value || norm(x.name) === norm(value));
        if (agent) {
          await this.desk.assign(ticketId, agent.id);
          return `Assigned to ${agent.name}`;
        }
        const load = await this.loads();
        const team = all
          .filter((x) => norm(x.team) === norm(value) && norm(x.status) !== 'offline')
          .sort((x, y) => (load.get(x.id) ?? 0) - (load.get(y.id) ?? 0));
        if (!team.length) throw new Error(`No agent or team "${value}"`);
        await this.desk.assign(ticketId, team[0].id, team[0].team);
        return `Assigned to ${team[0].name} (${team[0].team})`;
      }
      case 'Escalate':
        await this.desk.escalate(
          ticketId,
          a.details || `Automation rule ${ruleName}`,
          value || undefined,
        );
        return `Escalated${value ? ` to ${value}` : ''}`;
      case 'Update Status': {
        const s = norm(value).replace(/\s+/g, '_');
        if (s === 'in_progress') await this.desk.start(ticketId);
        else if (s === 'pending')
          await this.desk.pend(ticketId, a.details || `Automation rule ${ruleName}`);
        else if (s === 'resolved')
          await this.desk.resolve(ticketId, a.details || `Resolved by automation rule ${ruleName}`);
        else if (s === 'closed') await this.desk.close(ticketId, a.details || undefined);
        else throw new Error(`Status "${value}" cannot be set by a rule`);
        return `Status set to ${s.replace('_', ' ')}`;
      }
      case 'Set Priority':
        if (!['urgent', 'high', 'medium', 'low'].includes(norm(value)))
          throw new Error(`Priority "${value}" is not valid`);
        await this.desk.update(ticketId, { priority: norm(value) });
        return `Priority set to ${norm(value)}`;
      case 'Add Tag': {
        const tags = Array.from(
          new Set([
            ...(t.tags ?? []),
            ...value
              .split(',')
              .map((x) => x.trim())
              .filter(Boolean),
          ]),
        );
        await this.desk.update(ticketId, { tags });
        return `Tagged ${value}`;
      }
      case 'Add Note':
        await this.desk.comment(ticketId, a.details || value, true);
        return 'Internal note added';
      case 'Notify':
      case 'Send Email': {
        const to = value || t.customerEmail;
        if (!to || !to.includes('@')) throw new Error('No e-mail address to send to');
        const sent = await this.email.sendMail(
          to,
          `[${t.ticketNumber}] ${t.subject}`,
          `<p>${esc(a.details || `Update on ${t.ticketNumber}`)}</p>`,
        );
        if (!sent) throw new Error(`Mail to ${to} could not be sent`);
        await this.desk.comment(ticketId, `Automation rule ${ruleName} e-mailed ${to}`, true);
        return `E-mailed ${to}`;
      }
      default:
        throw new Error(`Unknown action ${a.type}`);
    }
  }

  /** New ticket: auto-assign, then the active "Ticket Created" automation rules in priority order. */
  async onTicketCreated(ticketId: string) {
    try {
      await this.autoAssign(ticketId);
      await this.runActive('Ticket Created', ticketId);
    } catch (e) {
      // Automation must never lose the ticket the user just created.
      this.logger.warn(
        `Automation on ticket ${ticketId} failed: ${e instanceof Error ? e.message : e}`,
      );
    }
  }

  /** The active rules of a trigger that run by themselves, lowest priority number first. */
  private async activeRules(...triggers: string[]): Promise<SupportAutomationRule[]> {
    const rules = await this.rules.find({ where: { active: true }, order: { priority: 'ASC' } });
    return rules.filter((r) => triggers.includes(r.trigger?.type) && runsByItself(r.trigger));
  }

  private async runActive(trigger: string, ticketId: string): Promise<boolean> {
    let ran = false;
    for (const r of await this.activeRules(trigger)) {
      if ((await this.runRule(r.id, ticketId)).applied) ran = true;
    }
    return ran;
  }

  /** The status before a change, for onTicketChanged. */
  async statusOf(ticketId: string): Promise<string | null> {
    const t = await this.prisma.supportTicket.findFirst({
      where: { id: ticketId },
      select: { status: true },
    });
    return t?.status ?? null;
  }

  /**
   * After a person changed a ticket: the "Status Changed" rules when its
   * status moved, then the "Ticket Updated" rules. What a rule changes does
   * not start other rules. True when a rule changed the ticket.
   */
  async onTicketChanged(ticketId: string, statusBefore: string | null): Promise<boolean> {
    try {
      const moved = (await this.statusOf(ticketId)) !== statusBefore;
      const a = moved ? await this.runActive('Status Changed', ticketId) : false;
      const b = await this.runActive('Ticket Updated', ticketId);
      return a || b;
    } catch (e) {
      // The person's change is saved; a rule that fails must not turn it into an error.
      this.logger.warn(
        `Automation on ticket ${ticketId} failed: ${e instanceof Error ? e.message : e}`,
      );
      return true;
    }
  }

  /**
   * The rules that wait for time to pass, in the caller's company. "SLA
   * Threshold" looks at open tickets whose clock runs, "Time-based" at every
   * ticket (closed ones only when the rule names a status). A rule handles a
   * ticket once, and leaves alone the tickets that were past its time before
   * it was switched on.
   */
  async runClockRules(now = new Date()): Promise<{ applied: number; failed: number }> {
    const rules = await this.activeRules(...CLOCK_TRIGGERS);
    const out = { applied: 0, failed: 0 };
    if (!rules.length) return out;
    const categories = new Map((await this.categories.find()).map((c) => [c.id, c.name]));
    const slas = new Map<string, ResolvedSla>();
    for (const rule of rules) {
      const criteria = rule.trigger.criteria ?? [];
      const isSla = rule.trigger.type === 'SLA Threshold';
      const status = criteria.some((c) => factKey(c.field) === 'status')
        ? undefined
        : isSla
          ? { in: OPEN_TICKET_STATUS_VALUES }
          : { notIn: ['closed', 'cancelled', 'Closed', 'Cancelled'] };
      const tickets = (
        (await this.prisma.supportTicket.findMany({
          where: { isActive: true, status },
          orderBy: { createdAt: 'asc' },
        })) as any[]
      ).filter(
        // The clock of a pending ticket is with the customer.
        (t) =>
          !isSla || (isOpenTicketStatus(t.status) && canonicalTicketStatus(t.status) !== 'pending'),
      );
      const since = await this.desk.statusSince(tickets);
      const known = { categories, slas, since };
      const waits = criteria.filter((c) => CLOCK_FACTS.includes(factKey(c.field) ?? ''));
      for (const t of tickets) {
        const facts = await this.facts(t, now, known);
        if (!criteria.every((c) => evaluateCondition(c, facts).passed)) continue;
        if (rule.activeSince) {
          const then = await this.facts(t, new Date(rule.activeSince), known);
          if (waits.every((c) => evaluateCondition(c, then).passed)) continue;
        }
        const clock = clocksOf(rule.trigger).includes('hoursInStatus')
          ? `status ${since.get(t.id)?.toISOString()}`
          : `opened ${t.reopenCount ?? 0}`;
        const run = await this.claim(rule, t.id, clock);
        if (!run) continue;
        let ok = false;
        try {
          const r = await this.runRule(rule.id, t.id, { now });
          ok = r.applied && r.actions.every((a) => a.ok);
        } catch (e) {
          this.logger.warn(
            `Rule ${rule.name} on ${t.ticketNumber} failed: ${e instanceof Error ? e.message : e}`,
          );
        }
        await this.runs.update({ id: run }, { ok });
        out[ok ? 'applied' : 'failed']++;
      }
    }
    return out;
  }

  /** Marks the ticket as handled by the rule; null when it already was. */
  private async claim(rule: SupportAutomationRule, ticketId: string, clock: string) {
    const r = await this.runs
      .createQueryBuilder()
      .insert()
      .values({ companyId: rule.companyId, ruleId: rule.id, ticketId, clock })
      .orIgnore()
      .returning(['id'])
      .execute();
    return (r.raw?.[0]?.id as string | undefined) ?? null;
  }

  // ─── Suggested replies ───────────────────────────────────────────────────

  /**
   * A reply drafted from the best-matching active response template (by the
   * words it shares with the ticket and its category) and the most helpful
   * matching published knowledge article, with placeholders filled in.
   * Confidence is the share of the template's keywords found in the ticket.
   */
  async suggestReply(ticketId: string, tone = 'professional') {
    const t = await this.ticket(ticketId);
    const facts = await this.facts(t);
    const text = norm(`${t.subject} ${t.description} ${(t.tags ?? []).join(' ')}`);
    const words = (s: string) =>
      Array.from(
        new Set(
          norm(s)
            .split(/[^a-z0-9]+/)
            .filter((w) => w.length > 3),
        ),
      );
    const ticketWords = new Set(words(text));

    const scored = (await this.templates.find({ where: { active: true } }))
      .map((tpl) => {
        const kw = words(
          `${tpl.name} ${tpl.subject ?? ''} ${(tpl.trigger?.conditions ?? []).join(' ')}`,
        );
        const hits = kw.filter((w) => ticketWords.has(w)).length;
        const categoryHit =
          facts.category && norm(tpl.category) === norm(facts.category as string) ? 1 : 0;
        return { tpl, score: kw.length ? (hits + categoryHit) / (kw.length + 1) : 0 };
      })
      .sort((a, b) => b.score - a.score || (b.tpl.usageCount ?? 0) - (a.tpl.usageCount ?? 0));
    const best = scored[0]?.score > 0 ? scored[0] : null;

    const subjectWords = words(t.subject).slice(0, 6);
    const articles = subjectWords.length
      ? await this.prisma.crmKnowledgeArticle.findMany({
          where: {
            isActive: true,
            status: 'published',
            OR: subjectWords.map((w) => ({ title: { contains: w, mode: 'insensitive' } })),
          } as any,
          take: 2,
          orderBy: { helpfulCount: 'desc' },
        })
      : [];

    const name = t.customerName?.split(' ')[0] || 'there';
    const greeting: Record<string, string> = {
      professional: `Dear ${t.customerName || 'Customer'},`,
      friendly: `Hi ${name}!`,
      empathetic: `Hi ${name}, I'm sorry for the trouble this has caused.`,
      technical: `Hello ${name},`,
      concise: `Hi ${name},`,
    };
    const customer = t.customerName || 'Customer';
    const agent = t.assignedAgentId
      ? await this.agents.findOne({ where: { id: t.assignedAgentId } })
      : null;
    const placeholders = {
      customerName: customer,
      name: customer,
      ticketNumber: t.ticketNumber,
      ticketId: t.ticketNumber,
      subject: t.subject,
      category: facts.category as string,
      priority: t.priority,
      status: norm(t.status).replace(/_/g, ' '),
      team: t.assignedTeam || agent?.team,
      agentName: agent?.name,
      slaResponse: t.firstResponseDue
        ? `${new Date(t.firstResponseDue).toISOString().slice(0, 16).replace('T', ' ')} UTC`
        : null,
      resolutionSummary: t.resolution,
    };
    // The reply opens with the greeting of the chosen tone, so the template's own is left out.
    const fill = (s: string) =>
      fillPlaceholders(s, placeholders)
        .replace(/^\s*(dear|hi|hello)\b[^,!\n]{0,80}[,!]\s*/i, '')
        .replace(/^[a-z]/, (c) => c.toUpperCase());
    const parts = [greeting[tone] ?? greeting.professional];
    if (best) parts.push(fill(best.tpl.body ?? ''));
    else
      parts.push(
        `Thank you for contacting us about "${t.subject}" (${t.ticketNumber}). We are looking into it and will update you shortly.`,
      );
    if (articles.length) {
      parts.push(
        `These articles may help:\n${articles.map((a) => `- ${a.title} (${a.articleNumber})`).join('\n')}`,
      );
    }
    if (tone !== 'concise') parts.push('Best regards,\nSupport Team');

    return {
      ticketId: t.id,
      ticketNumber: t.ticketNumber,
      subject: t.subject,
      response: parts.join('\n\n'),
      confidence: Math.round(
        (best ? Math.min(1, 0.4 + best.score) : articles.length ? 0.35 : 0.2) * 100,
      ),
      template: best ? { id: best.tpl.id, name: best.tpl.name } : null,
      articles: articles.map((a) => ({ id: a.id, title: a.title, articleNumber: a.articleNumber })),
    };
  }

  /** Sends a reply to the customer on the ticket and counts the template's use. */
  async sendReply(ticketId: string, content: string, templateId?: string) {
    if (!content.trim()) throw new BadRequestException('The reply is empty');
    const result = await this.desk.comment(ticketId, content.trim(), false);
    if (templateId) await this.templates.increment({ id: templateId }, 'usageCount', 1);
    return result;
  }

  /** Thumbs up/down on a template's suggestion: running share of helpful votes. */
  async templateFeedback(templateId: string, helpful: boolean) {
    const tpl = await this.templates.findOne({ where: { id: templateId } });
    if (!tpl) throw new NotFoundException(`Template ${templateId} not found`);
    const n = Math.max(1, tpl.usageCount ?? 0);
    const rate = Number(tpl.effectivenessRate) || 0;
    tpl.effectivenessRate = Math.round(((rate * n + (helpful ? 100 : 0)) / (n + 1)) * 100) / 100;
    return this.templates.save(tpl);
  }
}
