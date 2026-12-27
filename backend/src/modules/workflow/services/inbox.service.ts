import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Not, Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { PrismaService } from '../../prisma/prisma.service';
import { User, UserStatus } from '../../it-admin/entities/user.entity';
import { Project } from '../../project/entities/project.entity';
import {
  InboxActionDto,
  InboxFilter,
  InboxMarksDto,
  InboxQueryDto,
  InboxSort,
} from '../dto/inbox.dto';
import { ApprovalComment } from '../entities/approval-comment.entity';
import { InboxMark } from '../entities/inbox-mark.entity';
import { PendingApprovalItem } from '../entities/pending-approval-item.entity';
import { WorkflowApproval } from '../entities/workflow-approval.entity';
import { WorkflowDocument } from '../entities/workflow-document.entity';
import {
  ApprovalCaller,
  USER_ID,
  approverKeys,
  callerIds,
  canSeeApproval,
  isApprovalAdmin,
  isApproverOf,
  isParticipant,
} from './approval-access';
import { ApprovalRecord, approvalRecord, approvalTypeLabel, canView } from './approval-record';
import { ApprovalService } from './approval.service';
import { PendingApprovalItemService } from './pending-approval-item.service';
import { peopleNames } from './people-names';
import { stepStartTime, trackStep } from './sla.service';

export type InboxPriority = 'low' | 'medium' | 'high' | 'critical';
export type InboxSla = 'on-track' | 'warning' | 'breached';

/** One line of the inbox, whichever store it comes from. */
export interface InboxItem {
  /** The approval's id, or `queue-<id>` for an item of the company queue. */
  key: string;
  source: 'approval' | 'queue';
  reference: string;
  type: string;
  typeLabel: string;
  subject: string;
  requester: string;
  receivedAt: string;
  priority: InboxPriority;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  step: number;
  totalSteps: number;
  dueAt: string | null;
  sla: InboxSla | null;
  amount: number | null;
  currency: string | null;
  unread: boolean;
  flagged: boolean;
  snoozedUntil: string | null;
  canDecide: boolean;
  comments: number;
  attachments: number;
  /** The newest comment, as the second line of the list. */
  preview: string | null;
}

export interface InboxCounts {
  inbox: number;
  unread: number;
  flagged: number;
  overdue: number;
  dueSoon: number;
  snoozed: number;
  sent: number;
  done: number;
  /** Only for administrators; null hides the folder. */
  all: number | null;
  queue: number | null;
}

export interface InboxPage {
  items: InboxItem[];
  total: number;
  page: number;
  pageSize: number;
  types: Array<{ value: string; label: string }>;
  counts: InboxCounts;
}

export interface InboxStep {
  stepNumber: number;
  approver: string;
  role: string | null;
  status: string;
  decidedAt: string | null;
  comments: string | null;
  delegatedFrom: string | null;
  delegationReason: string | null;
}

export interface InboxDetail extends InboxItem {
  description: string | null;
  completedAt: string | null;
  canDelegate: boolean;
  canComment: boolean;
  steps: InboxStep[];
  record: ApprovalRecord | null;
  /** The reader's role does not open this kind of record. */
  recordHidden: boolean;
  /** Page the request was raised from; company queue only. */
  link: string | null;
  project: { name: string; code: string | null; url: string } | null;
  thread: Array<{ id: string; author: string; body: string; at: string }>;
  files: Array<{
    id: string;
    name: string;
    size: number | null;
    mimeType: string | null;
    url: string;
  }>;
}

export interface InboxActionResult {
  done: string[];
  failed: Array<{ key: string; message: string }>;
}

const OPEN = ['pending', 'in_review'];
const QUEUE = 'queue-';
const HOUR_MS = 60 * 60 * 1000;
/** Newest items read for one folder; older ones are reached by searching the reports. */
const FOLDER_LIMIT = 2000;
const PRIORITIES: Record<string, InboxPriority> = {
  low: 'low',
  normal: 'medium',
  medium: 'medium',
  high: 'high',
  urgent: 'critical',
  critical: 'critical',
};
const RANK: Record<InboxPriority, number> = { critical: 4, high: 3, medium: 2, low: 1 };

/** The priority its requester gave, else how long the approval has been waiting. */
export function approvalPriority(
  approval: Pick<WorkflowApproval, 'metadata' | 'approvalType' | 'createdAt'>,
  now = Date.now(),
): InboxPriority {
  const given = PRIORITIES[String(approval.metadata?.priority ?? '').toLowerCase()];
  if (given) {
    return given;
  }
  if (approval.approvalType?.includes('emergency')) {
    return 'critical';
  }
  const hours = (now - new Date(approval.createdAt).getTime()) / HOUR_MS;
  return hours > 48 ? 'critical' : hours > 24 ? 'high' : 'medium';
}

const iso = (d?: Date | string | null): string | null => {
  if (!d) {
    return null;
  }
  const date = new Date(d);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};
const amountOf = (v: unknown): number | null => (Number(v) ? Number(v) : null);
const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Failed');
const people = (a: WorkflowApproval) => [
  a.createdBy,
  ...(a.steps ?? []).flatMap((s) => [s.approverId, s.metadata?.delegatedFrom]),
];

function matchesFilter(item: InboxItem, filter?: InboxFilter): boolean {
  switch (filter) {
    case 'unread':
      return item.unread;
    case 'flagged':
      return item.flagged;
    case 'overdue':
      return item.sla === 'breached';
    case 'due-soon':
      return isDueSoon(item);
    default:
      return true;
  }
}

/** Not late yet, but due within a day. */
function isDueSoon(item: InboxItem, now = Date.now()): boolean {
  if (item.status !== 'pending' || !item.dueAt) {
    return false;
  }
  const left = new Date(item.dueAt).getTime() - now;
  return left > 0 && left <= 24 * HOUR_MS;
}

function compare(sort: InboxSort) {
  const newest = (a: InboxItem, b: InboxItem) => b.receivedAt.localeCompare(a.receivedAt);
  const due = (i: InboxItem) => (i.dueAt ? new Date(i.dueAt).getTime() : Infinity);
  return (a: InboxItem, b: InboxItem): number => {
    let order = 0;
    if (sort === 'oldest') {
      order = -newest(a, b);
    } else if (sort === 'priority') {
      order = RANK[b.priority] - RANK[a.priority];
    } else if (sort === 'due' && due(a) !== due(b)) {
      order = due(a) - due(b);
    }
    return order || newest(a, b) || a.key.localeCompare(b.key);
  };
}

/**
 * The workflow inbox: approvals waiting for the signed-in user, the ones they
 * raised or decided, and for administrators everything in the company plus the
 * company queue (workflow_pending_approvals). It keeps nothing of its own but
 * each user's marks; decisions go through ApprovalService and
 * PendingApprovalItemService, so their rules and events apply.
 */
@Injectable()
export class InboxService {
  private readonly logger = new Logger(InboxService.name);

  constructor(
    @InjectRepository(WorkflowApproval)
    private readonly approvals: Repository<WorkflowApproval>,
    @InjectRepository(ApprovalComment)
    private readonly comments: Repository<ApprovalComment>,
    @InjectRepository(WorkflowDocument)
    private readonly documents: Repository<WorkflowDocument>,
    @InjectRepository(PendingApprovalItem)
    private readonly queue: Repository<PendingApprovalItem>,
    @InjectRepository(InboxMark)
    private readonly marks: Repository<InboxMark>,
    private readonly approvalService: ApprovalService,
    private readonly queueService: PendingApprovalItemService,
    private readonly dataSource: DataSource,
    private readonly prisma: PrismaService,
  ) {}

  async list(caller: ApprovalCaller, query: InboxQueryDto = {}): Promise<InboxPage> {
    const folder = query.folder ?? 'inbox';
    if ((folder === 'all' || folder === 'queue') && !isApprovalAdmin(caller)) {
      throw new ForbiddenException('Only administrators see every approval of the company');
    }
    const marks = await this.marksOf(caller);
    const waiting = await this.toItems(await this.waitingFor(caller), caller, marks);
    const now = new Date().toISOString();
    const isSnoozed = (i: InboxItem) => !!i.snoozedUntil && i.snoozedUntil > now;
    const inbox = waiting.filter((i) => !isSnoozed(i));
    const snoozed = waiting.filter(isSnoozed);

    let items: InboxItem[];
    if (folder === 'inbox') {
      items = inbox;
    } else if (folder === 'snoozed') {
      items = snoozed;
    } else if (folder === 'queue') {
      items = (await this.openQueue()).map((q) => this.queueItem(q, caller, marks));
    } else {
      items = await this.toItems(await this.folderRows(folder, caller), caller, marks);
    }

    const types = [...new Map(items.map((i) => [i.type, i.typeLabel])).entries()]
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label));

    const words = (query.search ?? '').toLowerCase().split(/\s+/).filter(Boolean);
    const found = items
      .filter((i) => {
        if (query.type && i.type !== query.type) {
          return false;
        }
        if (!matchesFilter(i, query.filter)) {
          return false;
        }
        const text = `${i.subject} ${i.reference} ${i.requester} ${i.typeLabel}`.toLowerCase();
        return words.every((w) => text.includes(w));
      })
      .sort(compare(query.sort ?? 'newest'));

    const pageSize = query.pageSize ?? 50;
    // An action can empty the last page: show the one before it, not nothing.
    const page = Math.min(query.page ?? 1, Math.max(1, Math.ceil(found.length / pageSize)));
    const shown = found.slice((page - 1) * pageSize, page * pageSize);
    await this.addThreadInfo(shown);
    return {
      items: shown,
      total: found.length,
      page,
      pageSize,
      types,
      counts: await this.counts(caller, inbox, snoozed.length),
    };
  }

  /** One item with everything needed to decide on it. `ref` is its key or its reference number. */
  async detail(caller: ApprovalCaller, ref: string): Promise<InboxDetail> {
    const marks = await this.marksOf(caller);
    if (ref.startsWith(QUEUE)) {
      return this.queueDetail(await this.queueRow(caller, ref), caller, marks);
    }
    const approval = await this.findApproval(caller, ref);
    const names = await peopleNames(this.dataSource, people(approval));
    const item = this.approvalItem(approval, caller, marks, names);
    const nameOf = (id?: string | null) => (id ? (names.get(id) ?? this.plainName(id)) : '');
    const [thread, files, { record, hidden }, project] = await Promise.all([
      this.comments.find({ where: { approvalId: approval.id }, order: { createdAt: 'ASC' } }),
      this.approvalService.getAttachments(approval.id, caller),
      this.recordOf(caller, approval),
      USER_ID.test(approval.projectId ?? '') && canView(caller, 'PROJECT')
        ? this.dataSource.getRepository(Project).findOne({ where: { id: approval.projectId } })
        : null,
    ]);
    return {
      ...item,
      amount: item.amount ?? record?.amount ?? null,
      currency: item.currency ?? record?.currency ?? null,
      comments: thread.length,
      attachments: files.length,
      description: approval.description ?? null,
      completedAt: iso(approval.completedAt),
      canDelegate:
        item.status === 'pending' && (item.canDecide || isApprovalAdmin(caller, 'ADMIN_EDIT')),
      canComment: isParticipant(approval, caller) || isApprovalAdmin(caller, 'ADMIN_EDIT'),
      steps: [...approval.steps]
        .sort((a, b) => a.stepNumber - b.stepNumber)
        .map((s) => ({
          stepNumber: s.stepNumber,
          approver: nameOf(s.approverId) || 'Unknown user',
          role: s.approverRole ?? null,
          status: s.status,
          decidedAt: iso(s.decidedAt),
          comments: s.comments || null,
          delegatedFrom: nameOf(s.metadata?.delegatedFrom) || null,
          delegationReason: s.metadata?.delegationReason ?? null,
        })),
      record,
      recordHidden: hidden,
      link: null,
      project: project
        ? {
            name: project.name,
            code: project.projectCode ?? null,
            url: `/project-management/view/${project.id}`,
          }
        : null,
      thread: thread.map((c) => ({
        id: c.id,
        author: c.authorName || nameOf(c.authorId) || 'Unknown user',
        body: c.body,
        at: iso(c.createdAt)!,
      })),
      files: files.map((f) => ({
        id: f.id,
        name: f.fileName,
        size: amountOf(f.fileSize),
        mimeType: f.mimeType ?? null,
        url: f.fileUrl,
      })),
    };
  }

  /** The same decision on each item; one that is refused does not stop the others. */
  async act(caller: ApprovalCaller, body: InboxActionDto): Promise<InboxActionResult> {
    const userId = this.userId(caller);
    const comment = body.comment?.trim() || undefined;
    if ((body.action === 'reject' || body.action === 'send-back') && !comment) {
      throw new BadRequestException('Give a reason, so the requester knows what to change');
    }
    const result: InboxActionResult = { done: [], failed: [] };
    for (const key of new Set(body.keys)) {
      try {
        if (key.startsWith(QUEUE)) {
          await this.actOnQueue(caller, key, body.action, comment);
        } else if (!USER_ID.test(key)) {
          throw new NotFoundException('Approval not found');
        } else if (body.action === 'delegate') {
          await this.approvalService.delegate(key, caller, body.toUserId!, comment);
        } else {
          await this.approvalService.processAction(
            key,
            userId,
            body.action === 'approve' ? 'approve' : 'reject',
            body.action === 'send-back' ? `Sent back: ${comment}` : comment,
            caller,
          );
        }
        result.done.push(key);
      } catch (e) {
        this.logger.warn(`Inbox action ${body.action} on ${key} refused: ${messageOf(e)}`);
        result.failed.push({ key, message: messageOf(e) });
      }
    }
    return result;
  }

  /** Sets the caller's own marks; they are kept only for items the caller may see. */
  async mark(caller: ApprovalCaller, body: InboxMarksDto): Promise<{ updated: number }> {
    const userId = this.userId(caller);
    const set: Partial<InboxMark> = {};
    if (body.read !== undefined) {
      set.readAt = body.read ? new Date() : null;
    }
    if (body.flagged !== undefined) {
      set.flaggedAt = body.flagged ? new Date() : null;
    }
    if (body.snoozedUntil !== undefined) {
      set.snoozedUntil = body.snoozedUntil ? new Date(body.snoozedUntil) : null;
    }
    if (!Object.keys(set).length) {
      throw new BadRequestException('Nothing to mark');
    }
    const keys = await this.visibleKeys(caller, [...new Set(body.keys)]);
    if (!keys.length) {
      return { updated: 0 };
    }
    // Two windows may mark the same item at once: whichever comes second updates the row.
    await this.marks
      .createQueryBuilder()
      .insert()
      .values(
        keys.map((itemKey) => ({ companyId: TenantContext.companyId() ?? null, userId, itemKey })),
      )
      .orIgnore()
      .execute();
    await this.marks.update({ userId, itemKey: In(keys) }, set);
    return { updated: keys.length };
  }

  /** Colleagues who can sign in, to hand an approval on to. */
  async colleagues(caller: ApprovalCaller): Promise<Array<{ id: string; name: string }>> {
    const users = await this.dataSource.getRepository(User).find({
      select: ['id', 'username', 'firstName', 'lastName'],
      where: { status: UserStatus.ACTIVE, id: Not(this.userId(caller)) },
      order: { firstName: 'ASC', lastName: 'ASC' },
    });
    return users.map((u) => ({
      id: u.id,
      name: [u.firstName, u.lastName].filter(Boolean).join(' ') || u.username,
    }));
  }

  // ---------------------------------------------------------------------------

  private userId(caller: ApprovalCaller): string {
    if (!caller?.id) {
      throw new ForbiddenException('Not authenticated');
    }
    return caller.id;
  }

  private async marksOf(caller: ApprovalCaller): Promise<Map<string, InboxMark>> {
    const rows = await this.marks.find({ where: { userId: this.userId(caller) } });
    return new Map(rows.map((m) => [m.itemKey, m]));
  }

  private async byIds(rows: Array<{ id: string }>): Promise<WorkflowApproval[]> {
    if (!rows.length) {
      return [];
    }
    // Every step is loaded: the clock of a later step starts at the earlier step's decision.
    return this.approvals.find({
      where: { id: In(rows.map((r) => r.id)) },
      relations: ['steps'],
    });
  }

  /** Open approvals whose current step waits for the caller. */
  private async waitingFor(caller: ApprovalCaller): Promise<WorkflowApproval[]> {
    const rows = await this.approvals
      .createQueryBuilder('approval')
      .innerJoin('approval.steps', 'step')
      .select('approval.id', 'id')
      .where('step.approverId IN (:...ids)', { ids: approverKeys(caller) })
      .andWhere("step.status = 'pending'")
      .andWhere('step.stepNumber = approval.currentStep')
      .andWhere('approval.status IN (:...open)', { open: OPEN })
      .distinct(true)
      .getRawMany<{ id: string }>();
    // Someone who raised a request does not decide on it, even with the permission.
    return (await this.byIds(rows)).filter((a) => this.canDecide(a, caller));
  }

  private folderQuery(folder: 'sent' | 'done' | 'all', caller: ApprovalCaller) {
    const ids = callerIds(caller);
    const qb = this.approvals.createQueryBuilder('approval');
    if (folder === 'sent') {
      qb.where('approval.createdBy IN (:...ids)', { ids });
    }
    if (folder === 'done') {
      qb.innerJoin('approval.steps', 'step')
        .where('step.approverId IN (:...ids)', { ids })
        .andWhere("step.status IN ('approved', 'rejected')");
    }
    return qb;
  }

  private async folderRows(
    folder: 'sent' | 'done' | 'all',
    caller: ApprovalCaller,
  ): Promise<WorkflowApproval[]> {
    const rows = await this.folderQuery(folder, caller)
      .select('approval.id', 'id')
      .addSelect('approval.createdAt', 'at')
      .distinct(true)
      .orderBy('approval.createdAt', 'DESC')
      .limit(FOLDER_LIMIT)
      .getRawMany<{ id: string }>();
    return this.byIds(rows);
  }

  private async counts(
    caller: ApprovalCaller,
    inbox: InboxItem[],
    snoozed: number,
  ): Promise<InboxCounts> {
    const admin = isApprovalAdmin(caller);
    const [sent, done, all, queue] = await Promise.all([
      this.folderQuery('sent', caller).getCount(),
      this.folderQuery('done', caller).getCount(),
      admin ? this.folderQuery('all', caller).getCount() : null,
      admin ? this.queue.count({ where: this.queueWhere() }) : null,
    ]);
    const count = (filter: InboxFilter) => inbox.filter((i) => matchesFilter(i, filter)).length;
    return {
      inbox: inbox.length,
      unread: count('unread'),
      flagged: count('flagged'),
      overdue: count('overdue'),
      dueSoon: count('due-soon'),
      snoozed,
      sent,
      done,
      all,
      queue,
    };
  }

  private async toItems(
    rows: WorkflowApproval[],
    caller: ApprovalCaller,
    marks: Map<string, InboxMark>,
  ): Promise<InboxItem[]> {
    const names = await peopleNames(
      this.dataSource,
      rows.map((a) => a.createdBy),
    );
    return rows.map((a) => this.approvalItem(a, caller, marks, names));
  }

  /** A login name reads as a name; a database id and the actor of a job do not. */
  private plainName(id: string): string {
    return USER_ID.test(id) || id === 'system' ? '' : id;
  }

  private canDecide(a: WorkflowApproval, caller: ApprovalCaller): boolean {
    return (
      OPEN.includes(a.status) &&
      (a.steps ?? []).some(
        (s) =>
          s.stepNumber === a.currentStep && s.status === 'pending' && isApproverOf(s, a, caller),
      )
    );
  }

  private approvalItem(
    a: WorkflowApproval,
    caller: ApprovalCaller,
    marks: Map<string, InboxMark>,
    names: ReadonlyMap<string, string>,
  ): InboxItem {
    const open = OPEN.includes(a.status);
    const steps = a.steps ?? [];
    const canDecide = this.canDecide(a, caller);
    const sla = open ? trackStep(a, a.currentStep) : null;
    const meta = a.metadata ?? {};
    const mark = marks.get(a.id);
    const typeLabel = approvalTypeLabel(a.approvalType);
    const reference = String(meta.documentNumber ?? a.referenceId ?? '');
    return {
      key: a.id,
      source: 'approval',
      reference: USER_ID.test(reference) ? '' : reference,
      type: a.approvalType,
      typeLabel,
      subject: a.description?.trim() || `${typeLabel} waiting for a decision`,
      requester:
        String(meta.requestedByName ?? meta.requestedBy ?? '') ||
        (a.createdBy ? (names.get(a.createdBy) ?? this.plainName(a.createdBy)) : '') ||
        'Unknown requester',
      receivedAt: iso((canDecide && stepStartTime(a, a.currentStep)) || a.createdAt)!,
      priority: approvalPriority(a),
      status: open ? 'pending' : (a.status as InboxItem['status']),
      step: a.currentStep,
      totalSteps: new Set(steps.map((s) => s.stepNumber)).size || 1,
      dueAt: iso(sla?.dueTime),
      sla: sla?.status ?? null,
      amount: amountOf(meta.amount),
      currency: meta.currency ?? null,
      unread: canDecide && !mark?.readAt,
      flagged: !!mark?.flaggedAt,
      snoozedUntil: iso(mark?.snoozedUntil),
      canDecide,
      comments: 0,
      attachments: 0,
      preview: null,
    };
  }

  private async addThreadInfo(items: InboxItem[]): Promise<void> {
    const ids = items.filter((i) => i.source === 'approval').map((i) => i.key);
    if (!ids.length) {
      return;
    }
    const [comments, files] = await Promise.all([
      this.comments.find({ where: { approvalId: In(ids) }, order: { createdAt: 'ASC' } }),
      this.documents
        .createQueryBuilder('doc')
        .where("doc.metadata ->> 'approvalId' IN (:...ids)", { ids })
        .getMany(),
    ]);
    const byKey = new Map(items.map((i) => [i.key, i]));
    for (const c of comments) {
      const item = byKey.get(c.approvalId)!;
      item.comments += 1;
      item.preview = c.authorName ? `${c.authorName}: ${c.body}` : c.body;
    }
    for (const f of files) {
      byKey.get(String(f.metadata.approvalId))!.attachments += 1;
    }
  }

  /** By id, or by the number of the record: then the one waiting for the caller, else the newest. */
  private async findApproval(caller: ApprovalCaller, ref: string): Promise<WorkflowApproval> {
    const rows = await this.approvals.find({
      where: [{ referenceId: ref }, ...(USER_ID.test(ref) ? [{ id: ref }] : [])],
      relations: ['steps'],
      order: { createdAt: 'DESC' },
    });
    const seen = rows.filter((a) => canSeeApproval(a, caller));
    const none = new Map<string, InboxMark>();
    const found =
      seen.find((a) => a.id === ref) ??
      seen.find((a) => this.approvalItem(a, caller, none, new Map()).canDecide) ??
      seen[0];
    if (!found) {
      throw new NotFoundException(`There is no approval ${ref} that you can open`);
    }
    return found;
  }

  /** The preview still opens when the record behind it can't be read. */
  private async recordOf(caller: ApprovalCaller, approval: WorkflowApproval) {
    try {
      const known = await approvalRecord(
        { dataSource: this.dataSource, prisma: this.prisma },
        caller,
        approval.approvalType,
        approval.recordId ?? approval.referenceId,
      );
      if (known.record) {
        return known;
      }
      return (await this.approvalService.describeRecord(approval, caller)) ?? known;
    } catch (e) {
      this.logger.error(`Record of approval ${approval.id} could not be read: ${messageOf(e)}`);
      return { record: null, hidden: false };
    }
  }

  private async visibleKeys(caller: ApprovalCaller, keys: string[]): Promise<string[]> {
    const ids = keys.filter((k) => USER_ID.test(k));
    const rows = ids.length
      ? await this.approvals.find({ where: { id: In(ids) }, relations: ['steps'] })
      : [];
    const visible = rows.filter((a) => canSeeApproval(a, caller)).map((a) => a.id);
    const queued = keys
      .filter((k) => k.startsWith(QUEUE) && USER_ID.test(k.slice(QUEUE.length)))
      .map((k) => k.slice(QUEUE.length));
    if (queued.length && isApprovalAdmin(caller)) {
      const found = await this.queue.find({ where: { ...this.queueCompany(), id: In(queued) } });
      visible.push(...found.map((q) => QUEUE + q.id));
    }
    return visible;
  }

  // --- The company queue -----------------------------------------------------

  private queueCompany(): { companyId?: string } {
    const companyId = TenantContext.companyId();
    return companyId ? { companyId } : {};
  }

  private queueWhere() {
    return { ...this.queueCompany(), status: 'pending' };
  }

  private openQueue(): Promise<PendingApprovalItem[]> {
    return this.queue.find({
      where: this.queueWhere(),
      order: { createdAt: 'DESC' },
      take: FOLDER_LIMIT,
    });
  }

  private async queueRow(caller: ApprovalCaller, key: string): Promise<PendingApprovalItem> {
    const id = key.slice(QUEUE.length);
    const row =
      USER_ID.test(id) && isApprovalAdmin(caller)
        ? await this.queue.findOne({ where: { ...this.queueCompany(), id } })
        : null;
    if (!row) {
      throw new NotFoundException('There is no such item in the company queue');
    }
    return row;
  }

  private async actOnQueue(
    caller: ApprovalCaller,
    key: string,
    action: InboxActionDto['action'],
    comment?: string,
  ): Promise<void> {
    if (action === 'delegate') {
      throw new BadRequestException('Items of the company queue belong to nobody in particular');
    }
    const row = await this.queueRow(caller, key);
    if (!isApprovalAdmin(caller, 'ADMIN_EDIT')) {
      throw new ForbiddenException('Only administrators decide on the company queue');
    }
    await this.queueService.decide(
      row.companyId,
      row.id,
      action === 'approve' ? 'approve' : 'reject',
      action === 'send-back' ? `Sent back: ${comment}` : comment,
    );
  }

  private queueItem(
    q: PendingApprovalItem,
    caller: ApprovalCaller,
    marks: Map<string, InboxMark>,
  ): InboxItem {
    const key = QUEUE + q.id;
    const mark = marks.get(key);
    const status = (q.status ?? 'pending') as InboxItem['status'];
    // The due day counts to its end.
    const due = q.dueDate ? new Date(`${q.dueDate.slice(0, 10)}T23:59:59Z`) : null;
    const dueAt = iso(due);
    const left = dueAt ? new Date(dueAt).getTime() - Date.now() : null;
    const type = q.module || 'General';
    return {
      key,
      source: 'queue',
      reference: q.referenceNo ?? '',
      type,
      typeLabel: approvalTypeLabel(type),
      subject: q.title,
      requester: q.requestedBy || 'Unknown requester',
      receivedAt: iso(q.createdAt)!,
      priority: PRIORITIES[String(q.priority ?? '').toLowerCase()] ?? 'medium',
      status,
      step: Number(q.currentStep ?? 1),
      totalSteps: Math.max(1, Number(q.totalSteps ?? 1)),
      dueAt,
      sla:
        status !== 'pending' || left === null
          ? null
          : left < 0
            ? 'breached'
            : left <= 24 * HOUR_MS
              ? 'warning'
              : 'on-track',
      amount: amountOf(q.amount),
      currency: null,
      unread: status === 'pending' && !mark?.readAt,
      flagged: !!mark?.flaggedAt,
      snoozedUntil: null,
      canDecide: status === 'pending' && isApprovalAdmin(caller, 'ADMIN_EDIT'),
      comments: 0,
      attachments: 0,
      preview: q.description || null,
    };
  }

  private queueDetail(
    q: PendingApprovalItem,
    caller: ApprovalCaller,
    marks: Map<string, InboxMark>,
  ): InboxDetail {
    const item = this.queueItem(q, caller, marks);
    const history = Array.isArray(q.payload?.history)
      ? (q.payload.history as Array<Record<string, any>>)
      : [];
    const steps = history.map(
      (h): InboxStep => ({
        stepNumber: Number(h.step),
        approver: String(h.by ?? ''),
        role: h.stepName ?? null,
        status: h.decision === 'reject' ? 'rejected' : 'approved',
        decidedAt: iso(h.at),
        comments: h.comments ?? null,
        delegatedFrom: null,
        delegationReason: null,
      }),
    );
    if (item.status === 'pending') {
      steps.push({
        stepNumber: item.step,
        approver: 'Any administrator',
        role: q.step ?? null,
        status: 'pending',
        decidedAt: null,
        comments: null,
        delegatedFrom: null,
        delegationReason: null,
      });
    }
    return {
      ...item,
      description: q.description ?? null,
      completedAt: item.status === 'pending' ? null : iso(q.updatedAt),
      canDelegate: false,
      canComment: false,
      steps,
      record: null,
      recordHidden: false,
      link: q.moduleUrl || null,
      project: null,
      thread: [],
      files: [],
    };
  }
}
