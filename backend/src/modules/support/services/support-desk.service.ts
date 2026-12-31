import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { nextDocumentNumberPrisma } from '../../../common/numbering';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { PrismaService } from '../../prisma/prisma.service';
import { SupportAgent } from '../entities/support-agent.entity';
import { User } from '../../it-admin/entities/user.entity';
import { SupportTicketCategory } from '../entities/support-ticket-category.entity';
import { ResolvedSla, SLATrackingService } from './sla-tracking.service';

import {
  canonicalTicketStatus,
  isOpenTicketStatus,
  OPEN_TICKET_STATUS_VALUES,
} from './ticket-status';

const actor = () => TenantContext.current()?.username ?? 'system';
const companyId = () => TenantContext.current()?.companyId ?? '';

export const TICKET_STATUSES = [
  'new',
  'assigned',
  'in_progress',
  'pending',
  'resolved',
  'closed',
  'cancelled',
] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];
export const TICKET_PRIORITIES = ['urgent', 'high', 'medium', 'low'] as const;
export const TICKET_CHANNELS = [
  'email',
  'phone',
  'chat',
  'web',
  'portal',
  'social',
  'walk_in',
] as const;
export const TICKET_TYPES = ['question', 'incident', 'problem', 'request', 'complaint'] as const;
const OPEN: TicketStatus[] = ['new', 'assigned', 'in_progress', 'pending'];
const isOpen = (status: string) => isOpenTicketStatus(status);

export interface CreateTicketInput {
  subject: string;
  description: string;
  priority?: string;
  channel?: string;
  ticketType?: string;
  categoryId?: string;
  customerId?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  companyName?: string;
  tags?: string[];
}

export interface TicketFilters {
  status?: string;
  priority?: string;
  channel?: string;
  assignedAgentId?: string;
  customerId?: string;
  sla?: string;
  escalated?: boolean;
  search?: string;
}

/**
 * Support desk tickets (support_tickets, comments and history) with SLA
 * targets from the company's SLA settings and escalation by elapsed share of
 * the resolution time.
 *
 *   new -> assigned -> in_progress <-> pending (waiting on the customer)
 *   -> resolved -> closed; resolved/closed -> reopened (in_progress);
 *   any open status -> cancelled
 */
@Injectable()
export class SupportDeskService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sla: SLATrackingService,
    @InjectRepository(SupportAgent) private readonly agents: Repository<SupportAgent>,
    @InjectRepository(SupportTicketCategory)
    private readonly categories: Repository<SupportTicketCategory>,
  ) {}

  async list(f: TicketFilters = {}) {
    return this.matching(this.where(f), f.sla);
  }

  private where(f: TicketFilters) {
    const where: any = { isActive: true };
    if (f.status) where.status = { in: f.status.split(',').map((s) => s.trim()) };
    if (f.priority) where.priority = { in: f.priority.split(',').map((s) => s.trim()) };
    if (f.channel) where.channel = f.channel;
    if (f.assignedAgentId) where.assignedAgentId = f.assignedAgentId;
    if (f.customerId) where.customerId = f.customerId;
    if (f.escalated) where.escalationLevel = { gt: 0 };
    if (f.search) {
      where.OR = ['ticketNumber', 'subject', 'customerName', 'customerEmail'].map((k) => ({
        [k]: { contains: f.search, mode: 'insensitive' },
      }));
    }
    return where;
  }

  /**
   * One page of the list (1-based), with the total that matches the filters
   * and the board's counts over every match (not just this page): urgent,
   * open and unassigned, at risk and breached. The SLA state depends on the
   * clock, so it is worked out on a narrow read of every match first; only
   * the page's rows are then loaded in full.
   */
  async listPage(f: TicketFilters, page = 1, pageSize = 50) {
    const p = Math.max(1, Math.floor(Number(page)) || 1);
    const size = Math.min(500, Math.max(1, Math.floor(Number(pageSize)) || 50));
    const where = this.where(f);
    const now = new Date();
    const light = await this.prisma.supportTicket.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        priority: true,
        status: true,
        assignedAgentId: true,
        createdAt: true,
        resolutionDue: true,
        resolvedAt: true,
        resolutionBreached: true,
        firstResponseBreached: true,
        firstResponseAt: true,
        firstResponseDue: true,
      },
    });
    const wanted = f.sla ? f.sla.split(',').map((s) => s.trim()) : null;
    const states = light.map((t) => ({ t, sla: this.sla.state(t, now) }));
    const matches = wanted
      ? states.filter(
          ({ t, sla }) =>
            wanted.includes(sla) || (wanted.includes('breached') && this.responseBreached(t, now)),
        )
      : states;
    const counts = {
      urgent: matches.filter(({ t }) => t.priority === 'urgent').length,
      unassigned: matches.filter(({ t }) => !t.assignedAgentId && isOpen(t.status)).length,
      atRisk: matches.filter(({ sla }) => sla === 'at_risk').length,
      breached: matches.filter(({ sla }) => sla === 'breached').length,
    };
    const ids = matches.slice((p - 1) * size, p * size).map(({ t }) => t.id);
    const loaded = ids.length
      ? await this.prisma.supportTicket.findMany({ where: { id: { in: ids } } })
      : [];
    const byId = new Map(loaded.map((r) => [r.id, r]));
    const rows = ids.map((id) => byId.get(id)).filter((r): r is NonNullable<typeof r> => !!r);
    return {
      items: await this.withNames(rows, now),
      total: matches.length,
      page: p,
      pageSize: size,
      counts,
    };
  }

  /**
   * Every ticket matching the filters (no silent cap: the dashboard and the
   * export count them all). The SLA state depends on the clock, so it is
   * worked out for every match before anything is paged.
   */
  private async matching(where: any, sla?: string) {
    const now = new Date();
    const out = await this.withNames(
      await this.prisma.supportTicket.findMany({ where, orderBy: { createdAt: 'desc' } }),
      now,
    );
    if (!sla) return out;
    const wanted = sla.split(',').map((s) => s.trim());
    return out.filter(
      (t) =>
        wanted.includes(t.slaStatus) ||
        // A missed first response is a breach too, even while the resolution target still holds.
        (wanted.includes('breached') && this.responseBreached(t, now)),
    );
  }

  private responseBreached(
    t: {
      status: string;
      firstResponseBreached?: boolean | null;
      firstResponseAt?: Date | null;
      firstResponseDue?: Date | null;
    },
    now: Date,
  ) {
    if (t.firstResponseBreached) return true;
    if (t.status === 'cancelled' || !t.firstResponseDue) return false;
    const due = new Date(t.firstResponseDue).getTime();
    return t.firstResponseAt ? new Date(t.firstResponseAt).getTime() > due : now.getTime() > due;
  }

  async get(id: string) {
    const t = await this.load(id);
    const [comments, history] = await Promise.all([
      this.prisma.ticketComment.findMany({
        where: { ticketId: id, isActive: true },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.ticketHistory.findMany({
        where: { ticketId: id },
        orderBy: { createdAt: 'asc' },
      }),
    ]);
    const [view] = await this.withNames([t]);
    return { ...view, comments, history };
  }

  async create(input: CreateTicketInput) {
    let customerName = input.customerName?.trim() || null;
    let customerEmail = input.customerEmail ?? null;
    let customerPhone = input.customerPhone ?? null;
    if (input.customerId) {
      const c = await this.prisma.customer.findFirst({ where: { id: input.customerId } });
      if (!c) throw new BadRequestException('Customer not found');
      customerName = c.customerName;
      customerEmail = customerEmail ?? c.email;
      customerPhone = customerPhone ?? c.phone;
    }
    if (!customerName) throw new BadRequestException('Pick the customer or enter their name');
    let priority = input.priority;
    let category: any = null;
    if (input.categoryId) {
      category = await this.categories.findOne({ where: { id: input.categoryId } });
      if (!category) throw new BadRequestException('Category not found');
      priority = priority ?? category.defaultPriority;
    }
    priority = (TICKET_PRIORITIES as readonly string[]).includes(String(priority))
      ? String(priority)
      : 'medium';
    const now = new Date();
    const sla = await this.sla.resolve(priority);
    const due = this.sla.dueDates(sla, now);
    const ticketNumber = await nextDocumentNumberPrisma(
      this.prisma,
      'SupportTicket',
      'ticketNumber',
      {
        companyId: companyId(),
        format: (n) => `TKT-${String(n).padStart(6, '0')}`,
      },
    );
    const assignedAgentId = category?.defaultAgentId ?? null;
    const t = await this.prisma.supportTicket.create({
      data: {
        ticketCode: ticketNumber,
        ticketNumber,
        subject: input.subject.trim(),
        description: input.description.trim(),
        priority,
        channel: input.channel ?? 'email',
        source: 'agent_created',
        ticketType: input.ticketType ?? 'question',
        categoryId: category?.id ?? null,
        assignedTeam: category?.defaultTeam ?? null,
        assignedAgentId,
        customerId: input.customerId ?? null,
        customerName,
        customerEmail,
        customerPhone,
        companyName: input.companyName ?? null,
        status: assignedAgentId ? 'assigned' : 'new',
        firstResponseDue: due.firstResponseDue,
        resolutionDue: due.resolutionDue,
        tags: input.tags ?? [],
        remarks: `SLA ${sla.code}`,
        companyId: companyId(),
      } as any,
    });
    await this.log(
      t.id,
      'created',
      null,
      t.status,
      `SLA ${sla.code}: respond by ${due.firstResponseDue.toISOString()}, resolve by ${due.resolutionDue.toISOString()}`,
    );
    return this.get(t.id);
  }

  async update(
    id: string,
    data: Partial<
      Pick<
        CreateTicketInput,
        'subject' | 'description' | 'priority' | 'channel' | 'ticketType' | 'categoryId' | 'tags'
      >
    >,
  ) {
    const t = await this.load(id);
    this.expect(t, OPEN, 'edit');
    const patch: any = {};
    for (const k of [
      'subject',
      'description',
      'channel',
      'ticketType',
      'categoryId',
      'tags',
    ] as const) {
      if (data[k] !== undefined) patch[k] = data[k];
    }
    const notes: string[] = Object.keys(patch);
    if (data.priority && data.priority !== t.priority) {
      const sla = await this.sla.resolve(data.priority);
      const due = this.sla.dueDates(sla, new Date(t.createdAt));
      patch.priority = data.priority;
      patch.firstResponseDue = due.firstResponseDue;
      patch.resolutionDue = due.resolutionDue;
      patch.remarks = `SLA ${sla.code}`;
      notes.push(`priority ${t.priority} -> ${data.priority}`);
    }
    if (!notes.length) return this.get(id);
    await this.prisma.supportTicket.update({ where: { id }, data: patch });
    await this.log(id, 'updated', t.status, t.status, notes.join(', '));
    return this.get(id);
  }

  async assign(id: string, agentId: string, team?: string) {
    const t = await this.load(id);
    this.expect(t, OPEN, 'assign');
    const agent = await this.agents.findOne({ where: { id: agentId } });
    if (!agent) throw new BadRequestException('Agent not found');
    const current = canonicalTicketStatus(t.status) as TicketStatus;
    const to: TicketStatus = current === 'new' ? 'assigned' : current;
    await this.prisma.supportTicket.update({
      where: { id },
      data: {
        assignedAgentId: agent.id,
        assignedTeam: team ?? agent.team ?? t.assignedTeam,
        status: to,
      },
    });
    await this.log(id, 'assigned', t.status, to, agent.name);
    return this.get(id);
  }

  /**
   * Assign the ticket to the signed-in user's own agent record, matched by
   * login email within the company.
   */
  async assignToMe(id: string) {
    const ctx = TenantContext.current();
    const userId = ctx?.userId;
    const user = userId
      ? await this.agents.manager.findOne(User, { where: { id: userId }, select: ['id', 'email'] })
      : null;
    const email = user?.email?.trim().toLowerCase();
    const agent = email
      ? await this.agents
          .createQueryBuilder('a')
          .where('LOWER(a.email) = :email', { email })
          .andWhere(ctx?.companyId ? 'a.companyId = :companyId' : '1=1', {
            companyId: ctx?.companyId,
          })
          .getOne()
      : null;
    if (!agent) {
      throw new BadRequestException(
        'You are not set up as a support agent: add an agent with your login email first',
      );
    }
    return this.assign(id, agent.id);
  }

  async start(id: string) {
    const t = await this.load(id);
    this.expect(t, ['new', 'assigned', 'pending'], 'start work on');
    await this.prisma.supportTicket.update({ where: { id }, data: { status: 'in_progress' } });
    await this.log(
      id,
      canonicalTicketStatus(t.status) === 'pending' ? 'resumed' : 'started',
      t.status,
      'in_progress',
    );
    return this.get(id);
  }

  /** Waiting on the customer. */
  async pend(id: string, reason: string) {
    const t = await this.load(id);
    this.expect(t, ['assigned', 'in_progress'], 'set pending');
    await this.prisma.supportTicket.update({ where: { id }, data: { status: 'pending' } });
    await this.log(id, 'pending', t.status, 'pending', reason);
    return this.get(id);
  }

  /**
   * A reply to the customer (public) or an internal note. The first public
   * reply stops the first-response clock.
   */
  async comment(id: string, content: string, internal: boolean) {
    const t = await this.load(id);
    if (['closed', 'cancelled'].includes(t.status) && !internal) {
      throw new BadRequestException('Reopen the ticket to reply to the customer');
    }
    const by = actor();
    await this.prisma.ticketComment.create({
      data: {
        ticketId: id,
        content: content.trim(),
        isInternal: internal,
        isPublic: !internal,
        authorId: TenantContext.current()?.userId ?? null,
        authorName: by,
        authorType: 'agent',
        commentType: internal ? 'internal_note' : 'reply',
        companyId: companyId(),
      } as any,
    });
    const patch: any = {};
    if (!internal) {
      patch.responseCount = (t.responseCount ?? 0) + 1;
      if (!t.firstResponseAt) {
        const now = new Date();
        patch.firstResponseAt = now;
        if (t.firstResponseDue && now > new Date(t.firstResponseDue))
          patch.firstResponseBreached = true;
      }
      if (canonicalTicketStatus(t.status) === 'new') patch.status = 'in_progress';
    }
    if (Object.keys(patch).length)
      await this.prisma.supportTicket.update({ where: { id }, data: patch });
    await this.log(id, internal ? 'note_added' : 'replied', t.status, patch.status ?? t.status);
    return this.get(id);
  }

  async resolve(id: string, resolution: string, notes?: string) {
    const t = await this.load(id);
    this.expect(t, ['assigned', 'in_progress', 'pending'], 'resolve');
    const now = new Date();
    const patch: any = {
      status: 'resolved',
      resolution: resolution.trim(),
      resolutionNotes: notes?.trim() || null,
      resolvedAt: now,
      resolvedBy: actor(),
    };
    if (t.resolutionDue && now > new Date(t.resolutionDue)) patch.resolutionBreached = true;
    if (!t.firstResponseAt) {
      patch.firstResponseAt = now;
      if (t.firstResponseDue && now > new Date(t.firstResponseDue))
        patch.firstResponseBreached = true;
    }
    await this.prisma.supportTicket.update({ where: { id }, data: patch });
    await this.log(id, 'resolved', t.status, 'resolved', resolution.trim());
    return this.get(id);
  }

  async close(id: string, reason?: string) {
    const t = await this.load(id);
    this.expect(t, ['resolved'], 'close');
    await this.prisma.supportTicket.update({
      where: { id },
      data: {
        status: 'closed',
        closedAt: new Date(),
        closedBy: actor(),
        closureReason: reason?.trim() || 'resolved',
      },
    });
    await this.log(id, 'closed', t.status, 'closed', reason);
    return this.get(id);
  }

  /** The customer came back. The original due time stands. */
  async reopen(id: string, reason: string) {
    const t = await this.load(id);
    this.expect(t, ['resolved', 'closed'], 'reopen');
    await this.prisma.supportTicket.update({
      where: { id },
      data: {
        status: 'in_progress',
        resolvedAt: null,
        resolvedBy: null,
        closedAt: null,
        closedBy: null,
        reopenCount: (t.reopenCount ?? 0) + 1,
      },
    });
    await this.log(id, 'reopened', t.status, 'in_progress', reason);
    return this.get(id);
  }

  async cancel(id: string, reason: string) {
    const t = await this.load(id);
    this.expect(t, OPEN, 'cancel');
    await this.prisma.supportTicket.update({
      where: { id },
      data: {
        status: 'cancelled',
        closedAt: new Date(),
        closedBy: actor(),
        closureReason: reason.trim(),
      },
    });
    await this.log(id, 'cancelled', t.status, 'cancelled', reason);
    return this.get(id);
  }

  async escalate(id: string, reason: string, escalateTo?: string) {
    const t = await this.load(id);
    this.expect(t, OPEN, 'escalate');
    await this.raise(t, (t.escalationLevel ?? 0) + 1, escalateTo ?? null, reason, actor());
    return this.get(id);
  }

  async rate(id: string, score: number, feedback?: string) {
    const t = await this.load(id);
    this.expect(t, ['resolved', 'closed'], 'rate');
    await this.prisma.supportTicket.update({
      where: { id },
      data: {
        csatScore: score,
        csatFeedback: feedback?.trim() || null,
        csatSubmittedAt: new Date(),
      },
    });
    await this.log(
      id,
      'csat_recorded',
      t.status,
      t.status,
      `${score}/5${feedback ? `: ${feedback}` : ''}`,
    );
    return this.get(id);
  }

  /**
   * Flag missed first-response and resolution targets and escalate open
   * tickets that reached a threshold of their priority's SLA settings.
   * Safe to run repeatedly. `dueAfter` leaves out tickets that were due before it.
   */
  async runSlaChecks(now = new Date(), opts: { dueAfter?: Date } = {}) {
    const open = await this.prisma.supportTicket.findMany({
      where: {
        isActive: true,
        status: { in: OPEN_TICKET_STATUS_VALUES },
        ...(opts.dueAfter ? { resolutionDue: { gte: opts.dueAfter } } : {}),
      },
    });
    const escalated: string[] = [];
    let breaches = 0;
    for (const t of open) {
      const patch: any = {};
      if (
        !t.firstResponseAt &&
        t.firstResponseDue &&
        now > new Date(t.firstResponseDue) &&
        !t.firstResponseBreached
      ) {
        patch.firstResponseBreached = true;
        breaches++;
      }
      if (t.resolutionDue && now > new Date(t.resolutionDue) && !t.resolutionBreached) {
        patch.resolutionBreached = true;
        breaches++;
      }
      if (Object.keys(patch).length) {
        await this.prisma.supportTicket.update({ where: { id: t.id }, data: patch });
        await this.log(
          t.id,
          'sla_breached',
          t.status,
          t.status,
          Object.keys(patch).join(', '),
          'system',
        );
      }
      if (canonicalTicketStatus(t.status) === 'pending') continue; // the clock is with the customer
      const sla = await this.sla.resolve(t.priority);
      const share = this.sla.elapsedShare(t, now, sla);
      const step = sla.steps
        .filter((s) => share >= s.atPercent && s.level > (t.escalationLevel ?? 0))
        .sort((a, b) => b.level - a.level)[0];
      if (step) {
        await this.raise(
          t,
          step.level,
          step.escalateTo,
          `${Math.round(step.atPercent * 100)}% of the resolution time used`,
          'system',
        );
        escalated.push(t.ticketNumber);
        if (step.ruleId) await this.sla.recordRuleExecution(step.ruleId);
      }
    }
    return { checked: open.length, escalated, breachesFlagged: breaches };
  }

  /** When each ticket got the status it has now. */
  async statusSince(
    tickets: Array<{
      id: string;
      createdAt: Date;
      resolvedAt?: Date | null;
      closedAt?: Date | null;
    }>,
  ): Promise<Map<string, Date>> {
    const changes = tickets.length
      ? await this.prisma.ticketHistory.groupBy({
          by: ['ticketId'],
          where: { ticketId: { in: tickets.map((t) => t.id) }, fieldChanged: 'status' },
          _max: { createdAt: true },
        })
      : [];
    const last = new Map(changes.map((c) => [c.ticketId, c._max.createdAt]));
    return new Map(
      tickets.map((t) => [
        t.id,
        new Date(last.get(t.id) ?? t.closedAt ?? t.resolvedAt ?? t.createdAt),
      ]),
    );
  }

  /** Percent of the resolution time a ticket has used at `now` (it stops when the ticket is resolved). */
  async timeUsedPercent(
    t: {
      priority: string;
      createdAt: Date;
      resolutionDue: Date | null;
      resolvedAt?: Date | null;
    },
    now = new Date(),
    known?: Map<string, ResolvedSla>,
  ): Promise<number> {
    const sla = known?.get(t.priority) ?? (await this.sla.resolve(t.priority));
    known?.set(t.priority, sla);
    const end = t.resolvedAt && new Date(t.resolvedAt) < now ? new Date(t.resolvedAt) : now;
    return Math.floor(this.sla.elapsedShare(t, end, sla) * 100);
  }

  /** SLA performance for the SLA pages. */
  async slaDashboard(now = new Date()) {
    const all = await this.withNames(
      await this.prisma.supportTicket.findMany({ where: { isActive: true } }),
      now,
    );
    const open = all.filter((t) => isOpen(t.status));
    const responded = all.filter((t) => t.firstResponseAt);
    const resolved = all.filter((t) => t.resolvedAt);
    const avgMin = (xs: number[]) =>
      xs.length ? Math.round(xs.reduce((s, x) => s + x, 0) / xs.length) : 0;
    const mins = (a: Date, b: Date) => (new Date(b).getTime() - new Date(a).getTime()) / 60_000;
    const byPriority: Record<string, any> = {};
    for (const p of TICKET_PRIORITIES) {
      const rows = all.filter((t) => t.priority === p);
      const done = rows.filter((t) => t.resolvedAt);
      byPriority[p] = {
        total: rows.length,
        open: rows.filter((t) => isOpen(t.status)).length,
        breached: rows.filter((t) => t.slaStatus === 'breached').length,
        compliance: done.length
          ? Math.round((done.filter((t) => t.slaStatus === 'met').length / done.length) * 100)
          : null,
      };
    }
    const settings = await this.sla.settingsFor();
    return {
      totalTickets: all.length,
      openTickets: open.length,
      atRisk: open.filter((t) => t.slaStatus === 'at_risk').length,
      breachedOpen: open.filter((t) => t.slaStatus === 'breached').length,
      escalatedOpen: open.filter((t) => (t.escalationLevel ?? 0) > 0).length,
      firstResponseCompliance: responded.length
        ? Math.round(
            (responded.filter((t) => !t.firstResponseBreached).length / responded.length) * 1000,
          ) / 10
        : null,
      resolutionCompliance: resolved.length
        ? Math.round(
            (resolved.filter((t) => t.slaStatus === 'met').length / resolved.length) * 1000,
          ) / 10
        : null,
      averageFirstResponseMinutes: avgMin(
        responded.map((t) => mins(t.createdAt, t.firstResponseAt!)),
      ),
      averageResolutionMinutes: avgMin(resolved.map((t) => mins(t.createdAt, t.resolvedAt!))),
      byPriority,
      breaches: all
        .filter(
          (t) => t.firstResponseBreached || t.resolutionBreached || t.slaStatus === 'breached',
        )
        .slice(0, 100),
      watchList: open
        .filter((t) => t.slaStatus !== 'on_track' || (t.escalationLevel ?? 0) > 0)
        .sort((a, b) => String(a.resolutionDue).localeCompare(String(b.resolutionDue)))
        .slice(0, 50),
      targets: settings.configs,
      usingDefaults: !settings.saved,
    };
  }

  /** Each agent's live load and results from their tickets. */
  async agentStats(now = new Date()) {
    const [agents, tickets] = await Promise.all([
      this.agents.find({ order: { name: 'ASC' } }),
      this.prisma.supportTicket.findMany({
        where: { isActive: true, assignedAgentId: { not: null } },
        select: {
          assignedAgentId: true,
          status: true,
          createdAt: true,
          firstResponseAt: true,
          resolvedAt: true,
          resolutionDue: true,
          resolutionBreached: true,
          firstResponseBreached: true,
          csatScore: true,
        },
      }),
    ]);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const today = now.toDateString();
    const avg = (xs: number[]) =>
      xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null;
    return agents.map((a) => {
      const rows = tickets.filter((t) => t.assignedAgentId === a.id);
      const resolved = rows.filter((t) => t.resolvedAt);
      const responded = rows.filter((t) => t.firstResponseAt);
      const rated = rows.filter((t) => t.csatScore != null);
      return {
        ...a,
        openTickets: rows.filter((t) => isOpen(t.status)).length,
        overdueTickets: rows.filter(
          (t) =>
            isOpen(t.status) &&
            (t.resolutionBreached || (t.resolutionDue && now > new Date(t.resolutionDue))),
        ).length,
        resolvedToday: resolved.filter((t) => new Date(t.resolvedAt!).toDateString() === today)
          .length,
        resolvedThisMonth: resolved.filter((t) => new Date(t.resolvedAt!) >= monthStart).length,
        averageResolutionMinutes: avg(
          resolved.map(
            (t) => (new Date(t.resolvedAt!).getTime() - new Date(t.createdAt).getTime()) / 60_000,
          ),
        ),
        averageFirstResponseMinutes: avg(
          responded.map(
            (t) =>
              (new Date(t.firstResponseAt!).getTime() - new Date(t.createdAt).getTime()) / 60_000,
          ),
        ),
        csat: rated.length
          ? Math.round((rated.reduce((s, t) => s + (t.csatScore ?? 0), 0) / rated.length) * 10) / 10
          : null,
        slaCompliance: resolved.length
          ? Math.round(
              (resolved.filter((t) => !t.resolutionBreached && !t.firstResponseBreached).length /
                resolved.length) *
                100,
            )
          : null,
      };
    });
  }

  /** Ticket counts, open load, breaches and resolution time per category. */
  async categoryStats() {
    const [cats, tickets] = await Promise.all([
      this.categories.find({ order: { name: 'ASC' } }),
      this.prisma.supportTicket.findMany({
        where: { isActive: true },
        select: {
          categoryId: true,
          status: true,
          createdAt: true,
          resolvedAt: true,
          resolutionBreached: true,
          firstResponseBreached: true,
        },
      }),
    ]);
    const agentIds = cats.map((c) => c.defaultAgentId).filter((x): x is string => !!x);
    const agents = agentIds.length ? await this.agents.findByIds(agentIds) : [];
    return cats.map((c) => {
      const rows = tickets.filter((t) => t.categoryId === c.id);
      const done = rows.filter((t) => t.resolvedAt);
      const mins = done.map(
        (t) => (new Date(t.resolvedAt!).getTime() - new Date(t.createdAt).getTime()) / 60_000,
      );
      return {
        ...c,
        defaultAgentName: agents.find((a) => a.id === c.defaultAgentId)?.name ?? null,
        tickets: rows.length,
        open: rows.filter((t) => isOpen(t.status)).length,
        breached: rows.filter((t) => t.resolutionBreached || t.firstResponseBreached).length,
        averageResolutionMinutes: mins.length
          ? Math.round(mins.reduce((a, b) => a + b, 0) / mins.length)
          : null,
      };
    });
  }

  // ─── internals ─────────────────────────────────────────────────────────────

  private async raise(t: any, level: number, to: string | null, reason: string, by: string) {
    await this.prisma.supportTicket.update({
      where: { id: t.id },
      data: { escalationLevel: level, escalatedTo: to ?? t.escalatedTo },
    });
    await this.log(
      t.id,
      'escalated',
      t.status,
      t.status,
      `Level ${level}${to ? ` to ${to}` : ''}: ${reason}`,
      by,
    );
  }

  private async load(id: string) {
    const t = await this.prisma.supportTicket.findFirst({ where: { id, isActive: true } });
    if (!t) throw new NotFoundException(`Ticket ${id} not found`);
    return t;
  }

  private expect(t: { status: string }, allowed: TicketStatus[], verb: string) {
    if (!allowed.includes(canonicalTicketStatus(t.status) as TicketStatus)) {
      throw new BadRequestException(
        `Cannot ${verb} a ticket that is ${t.status.replace('_', ' ')}`,
      );
    }
  }

  private async log(
    ticketId: string,
    action: string,
    from: string | null,
    to: string | null,
    notes?: string | null,
    by = actor(),
  ) {
    await this.prisma.ticketHistory.create({
      data: {
        ticketId,
        action,
        fieldChanged: from !== to ? 'status' : null,
        oldValue: from,
        newValue: to,
        notes: notes ?? null,
        performedBy: by,
        performedByType: by === 'system' || by === 'automation' ? by : 'agent',
        companyId: companyId(),
      } as any,
    });
  }

  /** Adds agent names, the SLA state and time left. */
  private async withNames<
    T extends {
      assignedAgentId: string | null;
      status: string;
      createdAt: Date;
      resolutionDue: Date | null;
      resolvedAt: Date | null;
      resolutionBreached: boolean;
    },
  >(rows: T[], now = new Date()) {
    const ids = [...new Set(rows.map((r) => r.assignedAgentId).filter((x): x is string => !!x))];
    const agents = ids.length ? await this.agents.findByIds(ids) : [];
    return rows.map((r) => ({
      ...r,
      assignedAgentName: agents.find((a) => a.id === r.assignedAgentId)?.name ?? null,
      slaStatus: this.sla.state(r, now),
      minutesToResolutionDue:
        r.resolutionDue && !r.resolvedAt && isOpen(r.status)
          ? Math.round((new Date(r.resolutionDue).getTime() - now.getTime()) / 60_000)
          : null,
    }));
  }
}
