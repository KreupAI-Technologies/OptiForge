import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PrismaService } from '../../prisma/prisma.service';
import { EmailService } from '../../notifications/services/email.service';
import { companyOr, TenantContext } from '../../../common/tenancy/tenant-context';
import { nextDocumentNumberPrisma } from '../../../common/numbering';
import { SupportItilNote } from '../entities/support-itil-note.entity';
import { SupportAgent } from '../entities/support-agent.entity';
import { SupportKnownErrorService } from './support-known-error.service';
import {
  ChangeFieldsDto,
  CompleteChangeDto,
  CreateChangeDto,
  RootCauseDto,
  StartRcaDto,
} from '../dto/support-itil.dto';

const actor = () => TenantContext.current()?.username ?? 'system';
const esc = (s: unknown) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
const norm = (s: unknown) =>
  String(s ?? '')
    .trim()
    .toLowerCase();

/** Change statuses waiting for a CAB decision (assessment/approval are older spellings). */
export const CHANGE_PENDING = ['submitted', 'assessment', 'approval'];
export const CHANGE_CLOSED = ['closed', 'cancelled'];
export type RecordType = 'change' | 'problem' | 'incident';

/**
 * Where a change may go from its current status. Throws when the step is not
 * allowed, so the UI can't skip approval or restart a closed change.
 */
export function assertChangeStep(status: string, step: string) {
  const from: Record<string, string[]> = {
    submit: ['draft', 'rejected'],
    approve: CHANGE_PENDING,
    reject: CHANGE_PENDING,
    start: ['scheduled', 'on_hold'],
    hold: ['scheduled', 'implementing'],
    complete: ['implementing'],
    review: ['review'],
    edit: ['draft', 'rejected', ...CHANGE_PENDING, 'scheduled', 'on_hold'],
  };
  const allowed = from[step];
  if (step === 'cancel') {
    if (CHANGE_CLOSED.includes(status))
      throw new BadRequestException(`The change is already ${status}`);
    return;
  }
  if (!allowed?.includes(status)) {
    throw new BadRequestException(`Cannot ${step} a change that is ${status.replace(/_/g, ' ')}`);
  }
}

/** Where a problem may go from its current status. */
export function assertProblemStep(status: string, step: string) {
  const from: Record<string, string[]> = {
    rca: ['logged', 'assigned'],
    rootCause: ['logged', 'assigned', 'investigating'],
    resolve: ['investigating', 'known_error'],
    close: ['resolved'],
  };
  if (!from[step]?.includes(status)) {
    throw new BadRequestException(
      `A problem that is ${status.replace(/_/g, ' ')} cannot take that step`,
    );
  }
}

/**
 * Change, problem and incident lifecycles over the ITIL tables, with a note
 * trail per record.
 */
@Injectable()
export class ItilLifecycleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
    private readonly knownErrors: SupportKnownErrorService,
    @InjectRepository(SupportItilNote) private readonly notes: Repository<SupportItilNote>,
    @InjectRepository(SupportAgent) private readonly agents: Repository<SupportAgent>,
  ) {}

  private company() {
    return companyOr(undefined, 'company-1');
  }

  // ─── Notes ───────────────────────────────────────────────────────────────

  async addNote(recordType: RecordType, recordId: string, content: string, kind = 'comment') {
    await this.record(recordType, recordId);
    return this.notes.save(
      this.notes.create({
        companyId: this.company(),
        recordType,
        recordId,
        kind,
        content,
        author: actor(),
      }),
    );
  }

  listNotes(recordType: RecordType, recordId: string) {
    return this.notes.find({ where: { recordType, recordId }, order: { createdAt: 'DESC' } });
  }

  private async record(type: RecordType, id: string) {
    const found =
      type === 'change'
        ? await this.prisma.iTILChange.findFirst({ where: { id, isActive: true } })
        : type === 'problem'
          ? await this.prisma.iTILProblem.findFirst({ where: { id, isActive: true } })
          : await this.prisma.iTILIncident.findFirst({ where: { id, isActive: true } });
    if (!found) throw new NotFoundException(`The ${type} was not found`);
    return found as any;
  }

  // ─── Changes ─────────────────────────────────────────────────────────────

  async listChanges(q: { status?: string; changeType?: string; search?: string }) {
    const where: any = { isActive: true };
    if (q.status) where.status = { in: q.status.split(',').map((s) => s.trim()) };
    if (q.changeType) where.changeType = q.changeType;
    if (q.search) {
      where.OR = ['changeNumber', 'title', 'category', 'requestedBy'].map((k) => ({
        [k]: { contains: q.search, mode: 'insensitive' },
      }));
    }
    return this.prisma.iTILChange.findMany({
      where,
      include: { approvals: true },
      orderBy: [{ createdAt: 'desc' }],
      take: 500,
    });
  }

  async getChange(id: string) {
    const change = await this.prisma.iTILChange.findFirst({
      where: { id, isActive: true },
      include: { approvals: true },
    });
    if (!change) throw new NotFoundException('The change was not found');
    return { ...change, notes: await this.listNotes('change', id) };
  }

  private changeData(dto: ChangeFieldsDto) {
    const { plannedStartDate, plannedEndDate, ...rest } = dto;
    const data: any = { ...rest };
    if (plannedStartDate !== undefined)
      data.plannedStartDate = plannedStartDate ? new Date(plannedStartDate) : null;
    if (plannedEndDate !== undefined)
      data.plannedEndDate = plannedEndDate ? new Date(plannedEndDate) : null;
    if (
      data.plannedStartDate &&
      data.plannedEndDate &&
      data.plannedEndDate < data.plannedStartDate
    ) {
      throw new BadRequestException('The planned end is before the planned start');
    }
    return data;
  }

  async createChange(dto: CreateChangeDto) {
    const { submit, ...fields } = dto;
    if (!fields.title?.trim() || !fields.description?.trim()) {
      throw new BadRequestException('A change needs a title and a description');
    }
    const companyId = this.company();
    const changeNumber = await nextDocumentNumberPrisma(this.prisma, 'ITILChange', 'changeNumber', {
      companyId,
      format: (next) => `CHG${String(next).padStart(6, '0')}`,
    });
    const created = await this.prisma.iTILChange.create({
      data: {
        ...this.changeData(fields),
        requestedBy: fields.requestedBy || actor(),
        changeNumber,
        companyId,
        status: submit ? 'submitted' : 'draft',
      },
    });
    await this.addNote(
      'change',
      created.id,
      submit ? 'Raised and submitted for approval' : 'Saved as draft',
      submit ? 'submitted' : 'created',
    );
    return this.getChange(created.id);
  }

  async updateChange(id: string, dto: ChangeFieldsDto) {
    const c = await this.record('change', id);
    assertChangeStep(c.status, 'edit');
    await this.prisma.iTILChange.update({ where: { id }, data: this.changeData(dto) });
    return this.getChange(id);
  }

  private async moveChange(
    id: string,
    step: string,
    data: Record<string, unknown>,
    note: string,
    kind = step,
  ) {
    const c = await this.record('change', id);
    assertChangeStep(c.status, step);
    await this.prisma.iTILChange.update({ where: { id }, data });
    await this.addNote('change', id, note, kind);
    return this.getChange(id);
  }

  submitChange(id: string) {
    return this.moveChange(
      id,
      'submit',
      { status: 'submitted' },
      'Submitted for approval',
      'submitted',
    );
  }

  async decideChange(id: string, approved: boolean, comments?: string) {
    const c = await this.record('change', id);
    assertChangeStep(c.status, approved ? 'approve' : 'reject');
    if (approved && !c.plannedStartDate) {
      throw new BadRequestException('Set the planned start before approving the change');
    }
    const who = actor();
    await this.prisma.iTILChangeApproval.create({
      data: {
        changeId: id,
        approverId: who,
        approverName: who,
        approverRole: 'Change approver',
        decision: approved ? 'approved' : 'rejected',
        comments: comments ?? null,
        decidedAt: new Date(),
        companyId: c.companyId,
      },
    });
    return this.moveChange(
      id,
      approved ? 'approve' : 'reject',
      { status: approved ? 'scheduled' : 'rejected', reviewedBy: who, reviewedAt: new Date() },
      `${approved ? 'Approved' : 'Rejected'}${comments ? `: ${comments}` : ''}`,
      approved ? 'approved' : 'rejected',
    );
  }

  async startChange(id: string) {
    const c = await this.record('change', id);
    return this.moveChange(
      id,
      'start',
      { status: 'implementing', actualStartDate: c.actualStartDate ?? new Date() },
      c.status === 'on_hold' ? 'Implementation resumed' : 'Implementation started',
      'implementing',
    );
  }

  holdChange(id: string, reason: string) {
    return this.moveChange(id, 'hold', { status: 'on_hold' }, `Put on hold: ${reason}`, 'on_hold');
  }

  completeChange(id: string, dto: CompleteChangeDto) {
    return this.moveChange(
      id,
      'complete',
      { status: 'review', actualEndDate: new Date() },
      `Implementation ${dto.successful ? 'completed' : 'failed (backed out)'}${dto.notes ? `: ${dto.notes}` : ''}`,
      dto.successful ? 'implemented' : 'failed',
    );
  }

  reviewChange(id: string, notes: string) {
    return this.moveChange(
      id,
      'review',
      { status: 'closed', reviewNotes: notes, reviewedBy: actor(), reviewedAt: new Date() },
      `Post-implementation review: ${notes}`,
      'reviewed',
    );
  }

  cancelChange(id: string, reason: string) {
    return this.moveChange(
      id,
      'cancel',
      { status: 'cancelled' },
      `Cancelled: ${reason}`,
      'cancelled',
    );
  }

  // ─── Problems ────────────────────────────────────────────────────────────

  async getProblem(id: string) {
    const p = await this.record('problem', id);
    return { ...p, notes: await this.listNotes('problem', id) };
  }

  async startRca(id: string, dto: StartRcaDto) {
    const p = await this.record('problem', id);
    assertProblemStep(p.status, 'rca');
    await this.prisma.iTILProblem.update({
      where: { id },
      data: {
        status: 'investigating',
        assignedTo: dto.analyst,
        assignedGroup: dto.assignedGroup ?? p.assignedGroup,
        investigationStarted: new Date(),
      },
    });
    await this.addNote(
      'problem',
      id,
      `Root cause analysis started by ${dto.analyst} using ${dto.method}`,
      'rca_started',
    );
    return this.getProblem(id);
  }

  async recordRootCause(id: string, dto: RootCauseDto) {
    const p = await this.record('problem', id);
    assertProblemStep(p.status, 'rootCause');
    let knownErrorId: string | undefined;
    if (dto.documentKnownError) {
      const ke = await this.knownErrors.create({
        companyId: p.companyId,
        title: p.title,
        description: dto.rootCause,
        workaround: dto.workaround ?? '',
        status: 'Active',
        category: p.category ?? undefined,
        severity: dto.severity ?? 'medium',
        affectedSystems: p.affectedCIs ?? [],
        relatedProblems: [p.problemNumber],
      });
      knownErrorId = ke.id;
    }
    await this.prisma.iTILProblem.update({
      where: { id },
      data: {
        status: 'known_error',
        rootCause: dto.rootCause,
        workaround: dto.workaround ?? p.workaround,
        ...(knownErrorId ? { knownErrorId } : {}),
        investigationStarted: p.investigationStarted ?? new Date(),
      },
    });
    await this.addNote(
      'problem',
      id,
      `Root cause recorded${knownErrorId ? ' and known error documented' : ''}: ${dto.rootCause}`,
      'root_cause',
    );
    return this.getProblem(id);
  }

  async resolveProblem(id: string, notes?: string) {
    const p = await this.record('problem', id);
    assertProblemStep(p.status, 'resolve');
    if (!p.rootCause)
      throw new BadRequestException('Record the root cause before resolving the problem');
    await this.prisma.iTILProblem.update({
      where: { id },
      data: { status: 'resolved', resolvedAt: new Date() },
    });
    await this.addNote('problem', id, `Resolved${notes ? `: ${notes}` : ''}`, 'resolved');
    return this.getProblem(id);
  }

  async closeProblem(id: string) {
    const p = await this.record('problem', id);
    assertProblemStep(p.status, 'close');
    await this.prisma.iTILProblem.update({
      where: { id },
      data: { status: 'closed', closedAt: new Date() },
    });
    await this.addNote('problem', id, 'Closed', 'closed');
    return this.getProblem(id);
  }

  // ─── Incidents ───────────────────────────────────────────────────────────

  /** The assignee and the agents of the assigned group, with their contact details. */
  async incidentContacts(id: string) {
    const inc = await this.record('incident', id);
    const all = await this.agents.find({ order: { name: 'ASC' } });
    const assignee = inc.assignedTo
      ? (all.find(
          (a) =>
            a.id === inc.assignedTo ||
            norm(a.name) === norm(inc.assignedTo) ||
            norm(a.email) === norm(inc.assignedTo),
        ) ?? null)
      : null;
    const group = inc.assignedGroup
      ? all.filter((a) => norm(a.team) === norm(inc.assignedGroup) && a.id !== assignee?.id)
      : [];
    const pick = (a: SupportAgent) => ({
      id: a.id,
      name: a.name,
      email: a.email ?? null,
      phone: a.phone ?? null,
      team: a.team ?? null,
    });
    return { assignee: assignee ? pick(assignee) : null, group: group.map(pick) };
  }

  /** E-mails the incident to its assignee and assigned group. */
  async notifyIncident(id: string, message?: string) {
    const inc = await this.record('incident', id);
    const { assignee, group } = await this.incidentContacts(id);
    const to = Array.from(
      new Set([assignee, ...group].map((a) => a?.email).filter((e): e is string => !!e)),
    );
    if (!to.length) {
      throw new BadRequestException(
        'Nobody with an e-mail address is assigned to this incident (assignee or group)',
      );
    }
    const subject = `[${inc.incidentNumber}] ${inc.priority} incident: ${inc.title}`;
    const html =
      `<p><strong>${esc(inc.incidentNumber)}</strong> (${esc(inc.priority)}, ${esc(inc.status)})</p>` +
      `<p>${esc(inc.title)}</p>` +
      (message ? `<p>${esc(message)}</p>` : '') +
      `<p>${esc(inc.description)}</p>`;
    const results = await Promise.all(
      to.map(async (addr) => ({ addr, ok: await this.email.sendMail(addr, subject, html) })),
    );
    const sent = results.filter((r) => r.ok).map((r) => r.addr);
    const failed = results.filter((r) => !r.ok).map((r) => r.addr);
    await this.addNote(
      'incident',
      id,
      `Notified ${sent.join(', ') || 'nobody'}${failed.length ? `; failed: ${failed.join(', ')}` : ''}${message ? ` — ${message}` : ''}`,
      'notified',
    );
    return { sent, failed };
  }
}
