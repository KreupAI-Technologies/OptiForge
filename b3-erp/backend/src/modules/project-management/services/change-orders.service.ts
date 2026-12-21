import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { ChangeOrderEntity } from '../entities/change-order.entity';
import { Project } from '../../project/entities/project.entity';
import { Attachment } from '../../attachments/entities/attachment.entity';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { nextDocumentNumber } from '../../../common/numbering/document-sequence';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';
import { EmailService } from '../../notifications/services/email.service';
import {
  ChangeOrderBulkDto,
  ChangeOrderImplementationDto,
  ChangeOrderNotifyDto,
  CreateChangeOrderDto,
  UpdateChangeOrderDto,
} from '../dto/change-order.dto';
import { escapeHtml, escapeHtmlLines } from '../../../common/utils/html-escape';

/** Attachments of a change order live in the shared attachments table under this type. */
export const CHANGE_ORDER_ATTACHMENT_TYPE = 'pm-change-order';

export const CO_STATUS = {
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  IN_PROGRESS: 'In Progress',
  COMPLETED: 'Completed',
} as const;

/** Rows from before the workflow still waiting for a decision. */
const AWAITING_DECISION: string[] = [CO_STATUS.SUBMITTED, 'Pending', 'Under Review'];
const EDITABLE: string[] = [CO_STATUS.DRAFT, CO_STATUS.REJECTED, ...AWAITING_DECISION];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const actor = () =>
  TenantContext.current()?.username ?? TenantContext.current()?.userId ?? 'system';
const today = () => new Date().toISOString().slice(0, 10);

function addDays(date: string | Date | null | undefined, days: number): string | null {
  if (!date) return null;
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function dateOnly(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

/**
 * Project change orders: raised as a draft, submitted for a decision, approved
 * (by someone other than the requester) or rejected, then implemented.
 * Approval adds the cost impact to the project budget and the schedule impact
 * to its end date, once.
 */
@Injectable()
export class ChangeOrdersService {
  constructor(
    @InjectRepository(ChangeOrderEntity)
    private readonly repo: Repository<ChangeOrderEntity>,
    @InjectRepository(Project)
    private readonly projects: Repository<Project>,
    @InjectRepository(Attachment)
    private readonly attachments: Repository<Attachment>,
    @Optional() private readonly email?: EmailService,
  ) {}

  async findAll(
    filter: { status?: string; projectId?: string } = {},
  ): Promise<ChangeOrderEntity[]> {
    const where: Record<string, unknown> = {};
    if (filter.status)
      where.status = In(
        filter.status
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      );
    if (filter.projectId) where.projectId = filter.projectId;
    const rows = await this.repo.find({ where, order: { createdAt: 'DESC' } });
    return this.withAttachmentCounts(rows);
  }

  async findOne(id: string): Promise<ChangeOrderEntity> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Change order ${id} not found`);
    const [withCount] = await this.withAttachmentCounts([row]);
    return withCount;
  }

  private async withAttachmentCounts(rows: ChangeOrderEntity[]): Promise<ChangeOrderEntity[]> {
    if (!rows.length) return rows;
    const counts: Array<{ entityId: string; n: string }> = await this.attachments
      .createQueryBuilder('a')
      .select('a.entityId', 'entityId')
      .addSelect('COUNT(*)', 'n')
      .where('a.entityType = :t', { t: CHANGE_ORDER_ATTACHMENT_TYPE })
      .andWhere('a.entityId IN (:...ids)', { ids: rows.map((r) => r.id) })
      .groupBy('a.entityId')
      .getRawMany();
    const byId = new Map(counts.map((c) => [c.entityId, Number(c.n)]));
    for (const r of rows) r.attachments = byId.get(r.id) ?? 0;
    return rows;
  }

  private async project(ref: string, manager?: EntityManager, forUpdate = false): Promise<Project> {
    const repo = manager ? manager.getRepository(Project) : this.projects;
    const lock = forUpdate ? { lock: { mode: 'pessimistic_write' as const } } : {};
    const project = UUID.test(ref)
      ? await repo.findOne({ where: { id: ref }, ...lock })
      : await repo.findOne({ where: { projectCode: ref }, ...lock });
    if (!project) throw new BadRequestException(`Project ${ref} not found`);
    return project;
  }

  /**
   * Every read-modify-save of a change order goes through here: the row is
   * read under a write lock in a transaction, so approval, rejection, edits
   * and history appends serialize and never save a stale snapshot.
   */
  private locked<T>(
    id: string,
    fn: (row: ChangeOrderEntity, m: EntityManager) => Promise<T>,
  ): Promise<T> {
    return this.repo.manager.transaction(async (m) => {
      const row = await m
        .getRepository(ChangeOrderEntity)
        .findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!row) throw new NotFoundException(`Change order ${id} not found`);
      return fn(row, m);
    });
  }

  private log(row: ChangeOrderEntity, action: string, details?: string) {
    row.history = [
      ...(row.history ?? []),
      {
        at: new Date().toISOString(),
        by: actor(),
        action,
        details: details || undefined,
        status: row.status,
      },
    ];
  }

  async create(input: CreateChangeOrderDto): Promise<ChangeOrderEntity> {
    if (!input?.title?.trim()) throw new BadRequestException('Give the change order a title');
    const project = await this.project(input.projectId);
    const changeOrderNumber = await nextDocumentNumber(this.repo, 'changeOrderNumber', {
      prefix: `CO-${new Date().getFullYear()}-`,
      width: 4,
    });
    const impactOnCost = Number(input.impactOnCost ?? 0);
    const originalBudget = Number(project.budgetAllocated ?? 0);
    const originalEndDate = dateOnly(project.endDate ?? project.plannedEnd);
    const row = this.repo.create({
      changeOrderNumber,
      projectId: project.id,
      projectName: project.name,
      title: input.title.trim(),
      description: input.description,
      reason: input.reason,
      changeType: input.changeType ?? 'Other',
      priority: input.priority ?? 'Medium',
      impactOnCost,
      impactOnSchedule: Number(input.impactOnSchedule ?? 0),
      originalBudget,
      revisedBudget: originalBudget + impactOnCost,
      originalEndDate: originalEndDate ?? undefined,
      revisedEndDate: addDays(originalEndDate, Number(input.impactOnSchedule ?? 0)) ?? undefined,
      requestedBy: input.requestedBy?.trim() || actor(),
      requestedByRole: input.requestedByRole ?? 'Project Manager',
      requestDate: today(),
      remarks: input.remarks,
      status: CO_STATUS.DRAFT,
      createdBy: actor(),
    });
    this.log(row, 'Created', `Change order ${changeOrderNumber} raised`);
    const saved = await this.repo.save(row);
    return input.submit ? this.submit(saved.id) : saved;
  }

  async update(id: string, input: UpdateChangeOrderDto): Promise<ChangeOrderEntity> {
    return this.locked(id, async (row, m) => {
      if (!EDITABLE.includes(row.status)) {
        throw new ConflictException(`A change order that is ${row.status} can no longer be edited`);
      }
      const fields: Array<keyof UpdateChangeOrderDto> = [
        'changeType',
        'priority',
        'title',
        'description',
        'reason',
        'impactOnCost',
        'impactOnSchedule',
        'requestedBy',
        'requestedByRole',
        'remarks',
      ];
      for (const f of fields) {
        if (input[f] !== undefined) (row as any)[f] = input[f];
      }
      row.revisedBudget = Number(row.originalBudget ?? 0) + Number(row.impactOnCost ?? 0);
      row.revisedEndDate =
        addDays(row.originalEndDate, Number(row.impactOnSchedule ?? 0)) ??
        (row.revisedEndDate as any);
      this.log(row, 'Edited');
      return m.getRepository(ChangeOrderEntity).save(row);
    });
  }

  async submit(id: string): Promise<ChangeOrderEntity> {
    return this.locked(id, async (row, m) => {
      if (![CO_STATUS.DRAFT, CO_STATUS.REJECTED].includes(row.status as any)) {
        throw new ConflictException(
          `Only a draft or rejected change order can be submitted (this one is ${row.status})`,
        );
      }
      if (!row.title?.trim())
        throw new BadRequestException('Give the change order a title before submitting it');
      row.status = CO_STATUS.SUBMITTED;
      row.submittedBy = actor();
      row.submittedAt = new Date();
      row.rejectedBy = null as any;
      row.rejectedAt = null as any;
      row.rejectionReason = null as any;
      this.log(row, 'Submitted for approval');
      return m.getRepository(ChangeOrderEntity).save(row);
    });
  }

  /**
   * Approves and applies the change to the project in one transaction: the
   * budget grows by impactOnCost and the end date moves by impactOnSchedule.
   */
  async approve(id: string, remarks?: string): Promise<ChangeOrderEntity> {
    return this.locked(id, async (row, m) => {
      const repo = m.getRepository(ChangeOrderEntity);
      if (!AWAITING_DECISION.includes(row.status)) {
        throw new ConflictException(
          `Only a submitted change order can be approved (this one is ${row.status})`,
        );
      }
      assertNotOwnRecord({ createdBy: row.createdBy, submittedBy: row.submittedBy } as Record<
        string,
        unknown
      >);
      if (!row.appliedToProject && row.projectId) {
        // Locked so concurrent approvals of other change orders on the same
        // project apply their impacts one after another, not to a stale budget.
        const project = await this.project(row.projectId, m, true);
        const cost = Number(row.impactOnCost ?? 0);
        const days = Number(row.impactOnSchedule ?? 0);
        row.originalBudget = Number(project.budgetAllocated ?? 0);
        row.revisedBudget = row.originalBudget + cost;
        project.budgetAllocated = row.revisedBudget;
        const end = dateOnly(project.endDate ?? project.plannedEnd);
        if (end) {
          row.originalEndDate = end;
          row.revisedEndDate = addDays(end, days) ?? end;
          if (days) {
            if (project.endDate) project.endDate = row.revisedEndDate as any;
            if (project.plannedEnd) project.plannedEnd = row.revisedEndDate as any;
          }
        }
        await m.getRepository(Project).save(project);
        row.appliedToProject = true;
      }
      row.status = CO_STATUS.APPROVED;
      row.approvedBy = actor();
      row.approvalDate = today();
      if (remarks?.trim()) row.remarks = remarks.trim();
      this.log(
        row,
        'Approved',
        [remarks?.trim(), `Project budget ${row.originalBudget} -> ${row.revisedBudget}`]
          .filter(Boolean)
          .join('. '),
      );
      return repo.save(row);
    });
  }

  async reject(id: string, reason?: string): Promise<ChangeOrderEntity> {
    if (!reason?.trim()) throw new BadRequestException('Say why the change order is rejected');
    return this.locked(id, async (row, m) => {
      if (!AWAITING_DECISION.includes(row.status)) {
        throw new ConflictException(
          `Only a submitted change order can be rejected (this one is ${row.status})`,
        );
      }
      assertNotOwnRecord({ createdBy: row.createdBy, submittedBy: row.submittedBy } as Record<
        string,
        unknown
      >);
      row.status = CO_STATUS.REJECTED;
      row.rejectedBy = actor();
      row.rejectedAt = new Date();
      row.rejectionReason = reason.trim();
      this.log(row, 'Rejected', reason.trim());
      return m.getRepository(ChangeOrderEntity).save(row);
    });
  }

  async implementation(
    id: string,
    input: ChangeOrderImplementationDto,
  ): Promise<ChangeOrderEntity> {
    return this.locked(id, async (row, m) => {
      if (![CO_STATUS.APPROVED, CO_STATUS.IN_PROGRESS].includes(row.status as any)) {
        throw new ConflictException(
          `Only an approved change order can be implemented (this one is ${row.status})`,
        );
      }
      const progress = Math.max(0, Math.min(100, Math.round(Number(input.progress))));
      row.implementationProgress = progress;
      if (input.notes?.trim()) row.implementationNotes = input.notes.trim();
      if (!row.implementationDate) row.implementationDate = today();
      if (progress >= 100) {
        row.status = CO_STATUS.COMPLETED;
        row.completionDate = today();
        this.log(row, 'Implementation completed', input.notes);
      } else {
        row.status = CO_STATUS.IN_PROGRESS;
        this.log(row, `Implementation ${progress}%`, input.notes);
      }
      return m.getRepository(ChangeOrderEntity).save(row);
    });
  }

  /** Only a draft (never submitted, so never decided) may be deleted. */
  async remove(id: string): Promise<void> {
    await this.locked(id, async (row, m) => {
      if (row.status !== CO_STATUS.DRAFT) {
        throw new ConflictException(
          `Only a draft change order can be deleted (this one is ${row.status})`,
        );
      }
      await m.getRepository(ChangeOrderEntity).delete(id);
    });
  }

  /** Applies one action to many change orders; each succeeds or fails on its own. */
  async bulk(
    input: ChangeOrderBulkDto,
  ): Promise<{ done: string[]; failed: Array<{ id: string; error: string }> }> {
    const done: string[] = [];
    const failed: Array<{ id: string; error: string }> = [];
    for (const id of input.ids) {
      try {
        if (input.action === 'submit') await this.submit(id);
        else if (input.action === 'approve') await this.approve(id, input.remarks);
        else if (input.action === 'reject') await this.reject(id, input.remarks);
        else await this.remove(id);
        done.push(id);
      } catch (e) {
        failed.push({ id, error: (e as Error).message });
      }
    }
    return { done, failed };
  }

  /** Emails the change order to the stakeholders and records it in the history. */
  async notify(
    id: string,
    input: ChangeOrderNotifyDto,
  ): Promise<{ sent: string[]; failed: string[] }> {
    const row = await this.findOne(id);
    const details =
      input.includeDetails === false
        ? ''
        : `<p><b>${escapeHtml(row.changeOrderNumber)}</b> — ${escapeHtml(row.title)}<br/>Project: ${escapeHtml(row.projectName ?? row.projectId)}<br/>` +
          `Status: ${escapeHtml(row.status)}<br/>Cost impact: ${escapeHtml(row.impactOnCost)}<br/>Schedule impact: ${escapeHtml(row.impactOnSchedule)} days</p>`;
    const html = `${escapeHtmlLines(input.message ?? '')}${details}`;
    const sent: string[] = [];
    const failed: string[] = [];
    for (const to of input.recipients) {
      const ok = this.email ? await this.email.sendMail(to, input.subject, html) : false;
      (ok ? sent : failed).push(to);
    }
    // The mail round-trips can take a while; append to the current history
    // under the row lock rather than saving the snapshot read before sending.
    await this.locked(id, async (current, m) => {
      this.log(
        current,
        'Stakeholders notified',
        `${input.subject} — sent to ${sent.join(', ') || 'nobody'}${failed.length ? `; failed: ${failed.join(', ')}` : ''}`,
      );
      await m.getRepository(ChangeOrderEntity).save(current);
    });
    return { sent, failed };
  }
}
