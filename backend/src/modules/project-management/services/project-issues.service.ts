import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ProjectIssueEntity } from '../entities/project-issue.entity';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { nextDocumentNumber } from '../../../common/numbering/document-sequence';
import {
  CreateIssueDto,
  IssueAssignDto,
  IssueBulkDto,
  IssueCloseDto,
  IssueCommentDto,
  IssueEscalateDto,
  IssueLinkDto,
  ISSUE_CATEGORIES,
  ISSUE_PRIORITIES,
  IssueResolveDto,
  IssueRootCauseDto,
  IssueStatusDto,
  UpdateIssueDto,
} from '../dto/project-issue.dto';

const actor = () =>
  TenantContext.current()?.username ?? TenantContext.current()?.userId ?? 'system';
const today = () => new Date().toISOString().slice(0, 10);

/** Where each status may go next. Closed is final; resolving or closing has its own action. */
const NEXT: Record<string, string[]> = {
  Open: ['In Progress', 'Deferred'],
  'In Progress': ['Open', 'Deferred'],
  Deferred: ['Open', 'In Progress'],
  Resolved: ['In Progress'],
  Closed: [],
};

/**
 * Project issues and risks: logged, assigned, worked (status, comments,
 * links, escalation, root cause), resolved and closed. Every change lands in
 * the activity log.
 */
@Injectable()
export class ProjectIssuesService {
  constructor(
    @InjectRepository(ProjectIssueEntity)
    private readonly repo: Repository<ProjectIssueEntity>,
  ) {}

  async findAll(status?: string): Promise<ProjectIssueEntity[]> {
    const where: Record<string, unknown> = {};
    if (status)
      where.status = In(
        status
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      );
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<ProjectIssueEntity> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Issue ${id} not found`);
    return row;
  }

  private log(
    row: ProjectIssueEntity,
    text: string,
    kind: 'comment' | 'change' = 'change',
    isPrivate?: boolean,
  ) {
    row.activity = [
      ...(row.activity ?? []),
      { at: new Date().toISOString(), by: actor(), kind, text, isPrivate },
    ];
  }

  private open(row: ProjectIssueEntity) {
    if (row.status === 'Closed')
      throw new ConflictException(`${row.number || 'This issue'} is closed`);
  }

  async create(input: CreateIssueDto): Promise<ProjectIssueEntity> {
    if (!input?.title?.trim()) throw new BadRequestException('Give the issue a title');
    const type = input.type ?? 'Issue';
    const number = await nextDocumentNumber(this.repo, 'number', {
      prefix: `${type === 'Risk' ? 'RSK' : 'ISS'}-${new Date().getFullYear()}-`,
      width: 4,
    });
    const row = this.repo.create({
      ...input,
      title: input.title.trim(),
      type,
      number,
      status: 'Open',
      raisedBy: actor(),
      createdBy: actor(),
      raisedDate: today(),
    });
    this.log(row, `Logged ${number}`);
    return this.repo.save(row);
  }

  async update(id: string, input: UpdateIssueDto): Promise<ProjectIssueEntity> {
    const row = await this.findOne(id);
    this.open(row);
    const changed: string[] = [];
    for (const [k, v] of Object.entries(input ?? {})) {
      if (v === undefined || (row as any)[k] === v) continue;
      (row as any)[k] = v;
      changed.push(k);
    }
    if (changed.length) this.log(row, `Edited ${changed.join(', ')}`);
    return this.repo.save(row);
  }

  async comment(id: string, input: IssueCommentDto) {
    const row = await this.findOne(id);
    if (!input.comment?.trim()) throw new BadRequestException('Write a comment');
    this.log(row, input.comment.trim(), 'comment', !!input.isPrivate);
    return this.repo.save(row);
  }

  async assign(id: string, input: IssueAssignDto) {
    const row = await this.findOne(id);
    this.open(row);
    if (!input.assignedTo?.trim())
      throw new BadRequestException('Choose who the issue is assigned to');
    const from = row.assignedTo;
    row.assignedTo = input.assignedTo.trim();
    if (row.status === 'Open') row.status = 'In Progress';
    this.log(
      row,
      `Assigned to ${row.assignedTo}${from ? ` (was ${from})` : ''}${input.comment ? `: ${input.comment}` : ''}`,
    );
    return this.repo.save(row);
  }

  async setStatus(id: string, input: IssueStatusDto) {
    const row = await this.findOne(id);
    if (input.status === row.status) return row;
    if (input.status === 'Resolved' || input.status === 'Closed') {
      throw new BadRequestException(
        `Use ${input.status === 'Resolved' ? 'Resolve' : 'Close'} to record how the issue ended`,
      );
    }
    if (!(NEXT[row.status] ?? Object.keys(NEXT)).includes(input.status)) {
      throw new ConflictException(`An issue that is ${row.status} cannot move to ${input.status}`);
    }
    const from = row.status;
    row.status = input.status;
    if (from === 'Resolved') row.resolvedDate = null as any;
    this.log(row, `Status ${from} -> ${input.status}${input.comment ? `: ${input.comment}` : ''}`);
    return this.repo.save(row);
  }

  async link(id: string, input: IssueLinkDto) {
    const row = await this.findOne(id);
    const link = {
      itemType: input.itemType,
      itemId: input.itemId.trim(),
      relationshipType: input.relationshipType || 'Relates to',
      at: new Date().toISOString(),
      by: actor(),
    };
    if ((row.links ?? []).some((l) => l.itemType === link.itemType && l.itemId === link.itemId)) {
      throw new ConflictException(`${link.itemType} ${link.itemId} is already linked`);
    }
    row.links = [...(row.links ?? []), link];
    this.log(row, `${link.relationshipType} ${link.itemType} ${link.itemId}`);
    return this.repo.save(row);
  }

  async unlink(id: string, itemType: string, itemId: string) {
    const row = await this.findOne(id);
    const before = row.links ?? [];
    row.links = before.filter((l) => !(l.itemType === itemType && l.itemId === itemId));
    if (row.links.length === before.length)
      throw new NotFoundException(`${itemType} ${itemId} is not linked`);
    this.log(row, `Unlinked ${itemType} ${itemId}`);
    return this.repo.save(row);
  }

  async escalate(id: string, input: IssueEscalateDto) {
    const row = await this.findOne(id);
    this.open(row);
    if (!input.reason?.trim()) throw new BadRequestException('Say why the issue is escalated');
    row.escalatedTo = input.escalateTo.trim();
    row.escalationLevel = (row.escalationLevel ?? 0) + 1;
    if (input.urgency === 'Critical' || input.urgency === 'High')
      row.priority = input.urgency === 'Critical' ? 'P1' : 'P2';
    this.log(
      row,
      `Escalated (level ${row.escalationLevel}) to ${row.escalatedTo}: ${input.reason.trim()}`,
    );
    return this.repo.save(row);
  }

  async rootCause(id: string, input: IssueRootCauseDto) {
    const row = await this.findOne(id);
    row.rootCause = [input.rootCause.trim(), input.analysis?.trim()].filter(Boolean).join('\n\n');
    if (input.preventiveMeasures?.trim()) row.preventiveMeasures = input.preventiveMeasures.trim();
    this.log(row, `Root cause recorded: ${input.rootCause.trim()}`);
    return this.repo.save(row);
  }

  async resolve(id: string, input: IssueResolveDto) {
    const row = await this.findOne(id);
    this.open(row);
    if (row.status === 'Resolved') throw new ConflictException('The issue is already resolved');
    if (!input.resolution?.trim()) throw new BadRequestException('Describe the resolution');
    row.status = 'Resolved';
    row.resolution = input.resolution.trim();
    row.resolvedDate = today();
    if (input.actualCost !== undefined) row.actualCost = input.actualCost;
    if (input.actualDays !== undefined) row.actualDays = input.actualDays;
    if (input.lessonsLearned?.trim()) row.lessonsLearned = input.lessonsLearned.trim();
    this.log(row, `Resolved: ${row.resolution}`);
    return this.repo.save(row);
  }

  async close(id: string, input: IssueCloseDto) {
    const row = await this.findOne(id);
    if (row.status !== 'Resolved' && row.status !== 'Deferred') {
      throw new ConflictException('Resolve the issue (or defer it) before closing it');
    }
    if (!input.verified) throw new BadRequestException('Confirm the resolution has been verified');
    row.status = 'Closed';
    row.closedBy = actor();
    row.closureNotes = input.closureNotes?.trim() || (null as any);
    this.log(row, `Closed${row.closureNotes ? `: ${row.closureNotes}` : ''}`);
    return this.repo.save(row);
  }

  async bulk(input: IssueBulkDto) {
    const done: string[] = [];
    const failed: Array<{ id: string; error: string }> = [];
    for (const id of input.ids) {
      try {
        if (input.action === 'status') await this.setStatus(id, { status: input.value });
        else if (input.action === 'assign') await this.assign(id, { assignedTo: input.value });
        else if (input.action === 'category') {
          if (!ISSUE_CATEGORIES.includes(input.value))
            throw new BadRequestException(`Unknown category ${input.value}`);
          await this.update(id, { category: input.value });
        } else {
          if (!ISSUE_PRIORITIES.includes(input.value))
            throw new BadRequestException(`Unknown priority ${input.value}`);
          await this.update(id, { priority: input.value });
        }
        done.push(id);
      } catch (e) {
        failed.push({ id, error: (e as Error).message });
      }
    }
    return { done, failed };
  }

  /** Only an issue nobody has worked on yet (still Open, no comments) may be deleted. */
  async remove(id: string): Promise<void> {
    const row = await this.findOne(id);
    if (row.status !== 'Open' || (row.activity ?? []).some((a) => a.kind === 'comment')) {
      throw new ConflictException(
        'Only an open issue without comments can be deleted; close it instead',
      );
    }
    await this.repo.delete(id);
  }
}
