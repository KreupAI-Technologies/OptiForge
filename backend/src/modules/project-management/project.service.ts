import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { announceEvent } from '../../common/events/announce';
import { WorkflowEventType } from '../workflow/events/event-types';
import { TenantContext, companyOr } from '../../common/tenancy/tenant-context';
import { ProjectTask } from './entities/project-task.entity';
import { ChangeOrderEntity } from './entities/change-order.entity';
import {
  ArchiveProjectDto,
  BulkUpdateProjectsDto,
  CloneProjectDto,
  ProjectNoteDto,
} from './dto/project-actions.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Not, Repository } from 'typeorm';
import { Project, ProjectStatus, HandoverStatus } from '../project/entities/project.entity';
import {
  ProjectAttachment,
  AttachmentCategory,
} from '../project/entities/project-attachment.entity';
import { CreateProjectDto, ProjectDeliverableDto } from './dto/create-project.dto';
import { DeliverableEntity } from './entities/deliverable.entity';
import { UpdateProjectDto } from './dto/update-project.dto';
import { AttachmentsService } from '../attachments/services/attachments.service';
import { ProjectSettingsService } from './services/project-settings.service';
import { nextProjectNumber } from './services/project-number';

const ARCHIVED = 'archived';
const EDITABLE_FIELDS = new Set([
  'name',
  'clientName',
  'projectManagerId',
  'budgetAllocated',
  'budgetSpent',
  'salesOrderId',
  'location',
  'projectType',
  'clientContactPerson',
  'clientContactEmail',
  'priority',
  'status',
  'progress',
  'startDate',
  'endDate',
  'awardDate',
  'description',
]);
const actor = () =>
  TenantContext.current()?.username ?? TenantContext.current()?.userId ?? 'system';

/** Fields of the project form without a column: they live in metadata. */
const METADATA_TEXT = [
  'scope',
  'specialRequirements',
  'safetyRequirements',
  'currency',
  'department',
] as const;
const METADATA_FIELDS = new Set<string>([...METADATA_TEXT, 'contractValue', 'team', 'checklist']);

export function projectMetadata(
  current: Record<string, any> | undefined | null,
  dto: Partial<
    Record<(typeof METADATA_TEXT)[number], string | null> &
      Pick<CreateProjectDto, 'team' | 'checklist'> & { contractValue: number | null }
  >,
): Record<string, any> | undefined {
  const next: Record<string, any> = { ...(current ?? {}) };
  if (dto.contractValue !== undefined)
    next.contractValue = dto.contractValue === null ? null : Number(dto.contractValue);
  for (const key of METADATA_TEXT) {
    if (dto[key] !== undefined) next[key] = dto[key]?.trim() || null;
  }
  if (dto.team !== undefined) next.team = dto.team;
  if (dto.checklist !== undefined) next.checklist = dto.checklist;
  return Object.keys(next).length ? next : (current ?? undefined);
}

@Injectable()
export class ProjectService {
  constructor(
    @InjectRepository(Project)
    private projectRepository: Repository<Project>,
    @InjectRepository(ProjectAttachment)
    private attachmentRepository: Repository<ProjectAttachment>,
    private readonly attachments: AttachmentsService,
    private readonly settings: ProjectSettingsService,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  /** Raises a project event for workflow automations and the live feed. */
  private announce(type: WorkflowEventType, p: Project, extra: Record<string, unknown> = {}): void {
    announceEvent(
      this.events,
      type,
      {
        projectId: p.id,
        projectCode: p.projectCode,
        projectName: p.name,
        clientName: p.clientName,
        status: p.status,
        priority: p.priority,
        projectManagerId: p.projectManagerId,
        budgetAllocated: Number(p.budgetAllocated) || 0,
        salesOrderId: p.salesOrderId,
        ...extra,
      },
      p.companyId,
    );
  }

  private statusChanged(p: Project, previousStatus: string): void {
    if (previousStatus !== p.status) {
      this.announce(WorkflowEventType.PROJECT_STATUS_CHANGED, p, { previousStatus });
    }
  }

  // ... existing methods ...

  async addAttachments(
    projectId: string,
    files: Array<Express.Multer.File>,
    category: AttachmentCategory,
    comments?: string,
  ): Promise<ProjectAttachment[]> {
    if (!files?.length) {
      throw new BadRequestException('At least one file is required');
    }
    // Check the category before any bytes are stored, so a bad request
    // leaves no orphaned file behind.
    if (!Object.values(AttachmentCategory).includes(category)) {
      throw new BadRequestException(
        `category must be one of: ${Object.values(AttachmentCategory).join(', ')}`,
      );
    }
    const project = await this.findOne(projectId);
    const savedAttachments: ProjectAttachment[] = [];

    for (const file of files) {
      // Check for existing versions
      const existingAttachments = await this.attachmentRepository.find({
        where: { projectId: project.id, fileName: file.originalname },
        order: { version: 'DESC' },
      });

      const nextVersion = existingAttachments.length > 0 ? existingAttachments[0].version + 1 : 1;

      // Mark previous as not latest
      if (existingAttachments.length > 0) {
        await this.attachmentRepository.update(
          { id: existingAttachments[0].id },
          { isLatest: false },
        );
      }

      // Keep the bytes (S3 or local disk); the row links to their download.
      const { fileUrl } = await this.attachments.storeForRecord(
        file,
        'project',
        project.id,
        TenantContext.current()?.userId ?? null,
      );

      const attachment = this.attachmentRepository.create({
        projectId: project.id,
        fileName: file.originalname,
        fileUrl,
        category: category,
        mimeType: file.mimetype,
        fileSize: file.size,
        version: nextVersion,
        isLatest: true,
        comments: comments,
      });

      savedAttachments.push(await this.attachmentRepository.save(attachment));
    }

    return savedAttachments;
  }

  async updateHandoverStatus(id: string, status: HandoverStatus): Promise<Project> {
    if (!Object.values(HandoverStatus).includes(status)) {
      throw new BadRequestException(
        `Handover status must be one of ${Object.values(HandoverStatus).join(', ')}`,
      );
    }
    const project = await this.findOne(id);
    project.handoverStatus = status;
    return this.projectRepository.save(project);
  }

  async create(createProjectDto: CreateProjectDto): Promise<Project> {
    const projectCode = await this.generateProjectNumber();
    const project = this.projectRepository.create({
      name: createProjectDto.projectName,
      clientName: createProjectDto.customer,
      description:
        createProjectDto.description?.trim() || `Project for ${createProjectDto.customer}`,
      projectCode: projectCode,
      salesOrderId: createProjectDto.salesOrderNumber,
      projectManagerId: createProjectDto.projectManager,
      startDate: createProjectDto.startDate ? new Date(createProjectDto.startDate) : undefined,
      endDate: createProjectDto.endDate ? new Date(createProjectDto.endDate) : undefined,
      plannedStart: createProjectDto.startDate ? new Date(createProjectDto.startDate) : undefined,
      plannedEnd: createProjectDto.endDate ? new Date(createProjectDto.endDate) : undefined,
      status: createProjectDto.status || ProjectStatus.PLANNING,
      priority: createProjectDto.priority || 'medium',
      budgetAllocated: createProjectDto.budget || 0,
      location: createProjectDto.location,
      projectType: createProjectDto.projectType,
      awardDate: createProjectDto.awardDate ? new Date(createProjectDto.awardDate) : undefined,
      clientContactPerson: createProjectDto.clientContactPerson,
      clientContactEmail: createProjectDto.clientContactEmail,
      metadata: projectMetadata(undefined, createProjectDto),
    });
    const saved = await this.projectRepository.manager.transaction(async (m) => {
      const row = await m.save(project);
      await this.saveDeliverables(m, row, createProjectDto.deliverables);
      return row;
    });
    this.announce(WorkflowEventType.PROJECT_CREATED, saved);
    return saved;
  }

  /**
   * The deliverables typed on the project form, kept with all others in
   * pm_deliverables. One removed from the form goes away only when no work
   * was recorded on it.
   */
  private async saveDeliverables(
    m: EntityManager,
    project: Project,
    list?: ProjectDeliverableDto[],
  ): Promise<void> {
    if (!list) return;
    const repo = m.getRepository(DeliverableEntity);
    const kept = await repo.find({ where: { projectNumber: project.projectCode } });
    const byId = new Map(kept.map((d) => [d.id, d]));
    let next = kept.length;
    const rows = list.map((d) => {
      const row = d.id ? byId.get(d.id) : undefined;
      if (d.id && !row)
        throw new BadRequestException(`${d.name} is not a deliverable of this project`);
      const fields = {
        deliverableName: d.name,
        type: d.type ?? row?.type ?? 'Equipment',
        plannedDate: d.plannedDate ?? row?.plannedDate,
        description: d.details ?? row?.description ?? '',
        projectName: project.name,
      };
      if (row) return Object.assign(row, fields);
      next += 1;
      return repo.create({
        ...fields,
        companyId: companyOr(project.companyId, 'default'),
        projectNumber: project.projectCode,
        deliverableNumber: `${project.projectCode}-D${String(next).padStart(2, '0')}`,
        status: 'Not Started',
        progress: 0,
        dependencies: [],
        quantity: 1,
      });
    });
    const sent = new Set(list.map((d) => d.id).filter(Boolean));
    const dropped = kept.filter(
      (d) => !sent.has(d.id) && d.status === 'Not Started' && !Number(d.progress),
    );
    if (dropped.length) await repo.remove(dropped);
    if (rows.length) await repo.save(rows);
  }

  /** Archived projects are left out unless asked for (scope=archived|all). */
  async findAll(scope: string = 'active'): Promise<Project[]> {
    const where =
      scope === 'all'
        ? {}
        : scope === 'archived'
          ? { status: ARCHIVED }
          : { status: Not(ARCHIVED) };
    return this.projectRepository.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<Project> {
    const project = await this.projectRepository.findOne({ where: { id } });
    if (!project) {
      throw new NotFoundException(`Project with ID ${id} not found`);
    }
    return project;
  }

  /** Maps the form's field names (projectName, customer, budget, ...) onto the entity. */
  async update(id: string, dto: UpdateProjectDto): Promise<Project> {
    const project = await this.findOne(id);
    if (project.status === ARCHIVED)
      throw new ConflictException('Restore the project before editing it');
    const before = project.status;
    const map: Record<string, keyof Project> = {
      projectName: 'name',
      customer: 'clientName',
      projectManager: 'projectManagerId',
      budget: 'budgetAllocated',
      actualCost: 'budgetSpent',
      salesOrderNumber: 'salesOrderId',
    };
    for (const [k, v] of Object.entries(dto ?? {})) {
      if (v === undefined) continue;
      const field = (map[k] ?? k) as keyof Project;
      if (field === ('phase' as any)) {
        project.metadata = { ...(project.metadata ?? {}), phase: v };
        continue;
      }
      if (METADATA_FIELDS.has(k)) {
        project.metadata = projectMetadata(project.metadata, { [k]: v } as any);
        continue;
      }
      if (!EDITABLE_FIELDS.has(field as string)) continue;
      (project as any)[field] = v;
    }
    if (dto.startDate) project.plannedStart = new Date(dto.startDate);
    if (dto.endDate) project.plannedEnd = new Date(dto.endDate);
    const saved = await this.projectRepository.manager.transaction(async (m) => {
      const row = await m.save(project);
      await this.saveDeliverables(m, row, dto.deliverables);
      return row;
    });
    this.statusChanged(saved, before);
    return saved;
  }

  /**
   * Deletes a project only while nothing hangs off it: still planning, no
   * tasks, no change orders. Anything further along is archived instead.
   */
  async remove(id: string): Promise<void> {
    const project = await this.findOne(id);
    if (project.status !== 'planning') {
      throw new ConflictException(
        'Only a project still in planning can be deleted; archive it instead',
      );
    }
    const m = this.projectRepository.manager;
    const [tasks, changeOrders] = await Promise.all([
      m.count(ProjectTask, { where: { projectId: id } }),
      m.count(ChangeOrderEntity, { where: { projectId: id } }),
    ]);
    if (tasks || changeOrders) {
      throw new ConflictException(
        `The project has ${tasks} task(s) and ${changeOrders} change order(s); archive it instead`,
      );
    }
    await this.projectRepository.delete(id);
  }

  async archive(id: string, dto: ArchiveProjectDto): Promise<Project> {
    const project = await this.findOne(id);
    if (project.status === ARCHIVED) throw new ConflictException('The project is already archived');
    if (!dto.reason?.trim()) throw new BadRequestException('Say why the project is archived');
    project.metadata = {
      ...(project.metadata ?? {}),
      archived: {
        at: new Date().toISOString(),
        by: actor(),
        reason: dto.reason.trim(),
        previousStatus: project.status,
      },
    };
    const before = project.status;
    project.status = ARCHIVED;
    const saved = await this.projectRepository.save(project);
    this.statusChanged(saved, before);
    return saved;
  }

  async restore(id: string): Promise<Project> {
    const project = await this.findOne(id);
    if (project.status !== ARCHIVED) throw new ConflictException('The project is not archived');
    const prev = project.metadata?.archived?.previousStatus;
    project.status = prev && prev !== ARCHIVED ? prev : 'active';
    project.metadata = { ...(project.metadata ?? {}), archived: null };
    const saved = await this.projectRepository.save(project);
    this.statusChanged(saved, ARCHIVED);
    return saved;
  }

  /** Copies the project header (and optionally its budget) as a new planning project. */
  async clone(id: string, dto: CloneProjectDto): Promise<Project> {
    const src = await this.findOne(id);
    if (!dto.name?.trim()) throw new BadRequestException('Name the new project');
    const projectCode = dto.projectCode?.trim() || (await this.generateProjectNumber());
    if (await this.projectRepository.findOne({ where: { projectCode } })) {
      throw new ConflictException(`Project number ${projectCode} is already used`);
    }
    let start = src.startDate ? new Date(src.startDate) : undefined;
    let end = src.endDate ? new Date(src.endDate) : undefined;
    if (dto.newStartDate) {
      const shift = start ? new Date(dto.newStartDate).getTime() - start.getTime() : 0;
      start = new Date(dto.newStartDate);
      end = end ? new Date(end.getTime() + shift) : undefined;
    }
    const copy = this.projectRepository.create({
      name: dto.name.trim(),
      projectCode,
      clientName: src.clientName,
      description: src.description,
      location: src.location,
      projectType: src.projectType,
      priority: src.priority,
      projectManagerId: src.projectManagerId,
      clientContactPerson: src.clientContactPerson,
      clientContactEmail: src.clientContactEmail,
      status: ProjectStatus.PLANNING,
      progress: 0,
      budgetAllocated: dto.includeBudget === false ? 0 : src.budgetAllocated,
      startDate: start,
      endDate: end,
      plannedStart: start,
      plannedEnd: end,
      metadata: {
        clonedFrom: {
          id: src.id,
          projectCode: src.projectCode,
          by: actor(),
          at: new Date().toISOString(),
        },
      },
    });
    const saved = await this.projectRepository.save(copy);
    this.announce(WorkflowEventType.PROJECT_CREATED, saved, { clonedFrom: id });
    return saved;
  }

  async assignManager(id: string, projectManager: string, notes?: string): Promise<Project> {
    const project = await this.findOne(id);
    if (!projectManager?.trim()) throw new BadRequestException('Choose a project manager');
    project.projectManagerId = projectManager.trim();
    if (notes?.trim())
      this.pushNote(project, {
        text: `Manager set to ${projectManager.trim()}: ${notes.trim()}`,
        category: 'Assignment',
      });
    return this.projectRepository.save(project);
  }

  async addNote(id: string, dto: ProjectNoteDto): Promise<Project> {
    const project = await this.findOne(id);
    if (!dto.text?.trim()) throw new BadRequestException('Write the note');
    this.pushNote(project, dto);
    return this.projectRepository.save(project);
  }

  async removeNote(id: string, noteId: string): Promise<Project> {
    const project = await this.findOne(id);
    const notes: any[] = project.metadata?.notes ?? [];
    if (!notes.some((n) => n.id === noteId)) throw new NotFoundException('Note not found');
    project.metadata = { ...(project.metadata ?? {}), notes: notes.filter((n) => n.id !== noteId) };
    return this.projectRepository.save(project);
  }

  private pushNote(project: Project, dto: ProjectNoteDto) {
    const note = {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      text: dto.text.trim(),
      category: dto.category || 'General',
      pinned: !!dto.pinned,
      by: actor(),
      at: new Date().toISOString(),
    };
    project.metadata = {
      ...(project.metadata ?? {}),
      notes: [...(project.metadata?.notes ?? []), note],
    };
  }

  /** Applies the same status / priority / manager to many projects; each succeeds or fails alone. */
  async bulkUpdate(dto: BulkUpdateProjectsDto) {
    if (!dto.status && !dto.priority && !dto.projectManager) {
      throw new BadRequestException('Choose what to change');
    }
    const done: string[] = [];
    const failed: Array<{ id: string; error: string }> = [];
    for (const id of dto.ids) {
      try {
        const project = await this.findOne(id);
        if (project.status === ARCHIVED) throw new ConflictException('archived');
        const before = project.status;
        if (dto.status) project.status = dto.status;
        if (dto.priority) project.priority = dto.priority;
        if (dto.projectManager) project.projectManagerId = dto.projectManager;
        if (dto.notes?.trim())
          this.pushNote(project, { text: dto.notes.trim(), category: 'Bulk update' });
        await this.projectRepository.save(project);
        this.statusChanged(project, before);
        done.push(id);
      } catch (e) {
        failed.push({ id, error: (e as Error).message });
      }
    }
    return { done, failed };
  }

  /** The number the next new project will get (PREFIX-YYYY-NNNN, prefix from project settings). */
  async nextProjectNumber(): Promise<string> {
    return this.generateProjectNumber();
  }

  private async generateProjectNumber(): Promise<string> {
    const prefix = await this.settings.projectPrefix();
    const year = new Date().getFullYear();
    const head = `${prefix}-${year}-`;
    // Highest number this year with this prefix (zero-padded, so text order is number order).
    const last = await this.projectRepository
      .createQueryBuilder('project')
      .where('project.projectCode LIKE :head', { head: `${head}%` })
      .orderBy('LENGTH(project.projectCode)', 'DESC')
      .addOrderBy('project.projectCode', 'DESC')
      .getOne();
    return nextProjectNumber(prefix, year, last?.projectCode);
  }
}
