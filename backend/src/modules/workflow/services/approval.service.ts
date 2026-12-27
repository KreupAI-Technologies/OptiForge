import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { AttachmentsService } from '../../attachments/services/attachments.service';
import { User } from '../../it-admin/entities/user.entity';
import { ApprovalComment } from '../entities/approval-comment.entity';
import { ApprovalStep } from '../entities/approval-step.entity';
import { WorkflowApproval } from '../entities/workflow-approval.entity';
import { WorkflowDocument } from '../entities/workflow-document.entity';
import { WorkflowEventType, ApprovalEventPayload } from '../events/event-types';
import {
  ApprovalCaller,
  USER_ID,
  callerIds,
  canSeeApproval,
  isApprovalAdmin,
  isApproverOf,
  isParticipant,
  permissionOf,
} from './approval-access';
import { ApprovalRecords, NextLevel } from './approval-records';
import { EventBusService } from './event-bus.service';

@Injectable()
export class ApprovalService {
  private readonly logger = new Logger(ApprovalService.name);
  private records?: ApprovalRecords;

  constructor(
    @InjectRepository(WorkflowApproval)
    private approvalRepository: Repository<WorkflowApproval>,
    @InjectRepository(ApprovalStep)
    private stepRepository: Repository<ApprovalStep>,
    @InjectRepository(ApprovalComment)
    private commentRepository: Repository<ApprovalComment>,
    @InjectRepository(WorkflowDocument)
    private documentRepository: Repository<WorkflowDocument>,
    private readonly eventBusService: EventBusService,
    private readonly dataSource: DataSource,
    private readonly attachments: AttachmentsService,
  ) {}

  /** Called once at startup by the module that knows the business records. */
  connectRecords(records: ApprovalRecords): void {
    this.records = records;
  }

  /** The record of an approval whose type the inbox has no richer view for. */
  async describeRecord(approval: WorkflowApproval, caller: ApprovalCaller) {
    return this.records?.describe(approval, caller) ?? null;
  }

  /**
   * Create a new approval workflow
   */
  async createApproval(
    projectId: string,
    approvalType: string,
    referenceId: string,
    workflowType: 'sequential' | 'parallel' | 'conditional' = 'sequential',
    steps: { approverId: string; approverRole?: string; stepNumber: number }[],
    createdBy: string,
    description?: string,
  ): Promise<WorkflowApproval> {
    const approval = this.approvalRepository.create({
      projectId,
      approvalType,
      referenceId,
      workflowType,
      createdBy,
      description,
      status: 'pending',
      currentStep: 1,
    });

    const savedApproval = await this.approvalRepository.save(approval);

    const approvalSteps = steps.map((step) =>
      this.stepRepository.create({
        approvalId: savedApproval.id,
        approverId: step.approverId,
        approverRole: step.approverRole,
        stepNumber: step.stepNumber,
        status: 'pending',
      }),
    );

    await this.stepRepository.save(approvalSteps);

    // Emit event
    await this.eventBusService.emit<ApprovalEventPayload>(WorkflowEventType.APPROVAL_REQUIRED, {
      approvalId: savedApproval.id,
      entityType: approvalType,
      entityId: referenceId,
      entityNumber: referenceId, // Assuming ID is number for now, or fetch entity
      requiredApprovers: steps.map((s) => s.approverId),
      currentLevel: 1,
      maxLevel: steps.length, // Simplified
      userId: createdBy,
    });

    return this.getApproval(savedApproval.id);
  }

  /**
   * Process an approval action. The outcome is carried out on the business
   * record first: when the record refuses it, the approval stays open and the
   * approver sees why.
   */
  async processAction(
    approvalId: string,
    userId: string,
    action: 'approve' | 'reject',
    comments?: string,
    caller?: ApprovalCaller,
  ): Promise<WorkflowApproval> {
    const approval = await this.getApproval(approvalId);
    if (!['pending', 'in_review'].includes(approval.status)) {
      throw new BadRequestException(`This approval is already ${approval.status}`);
    }

    // Find relevant step
    const currentSteps = approval.steps.filter(
      (s) => s.stepNumber === approval.currentStep && s.status === 'pending',
    );

    // Steps name the approver by user id (or, in older data, username).
    const ctx = TenantContext.current();
    const who = ctx ? [ctx.userId, ctx.username] : [userId];
    const step =
      currentSteps.find((s) => who.includes(s.approverId)) ??
      currentSteps.find((s) => caller && isApproverOf(s, approval, caller));

    if (!step && caller && callerIds(caller).includes(approval.createdBy)) {
      throw new ForbiddenException('You cannot approve or reject your own request');
    }
    if (!step) {
      throw new NotFoundException(
        `No pending approval found for user ${userId} in step ${approval.currentStep}`,
      );
    }

    const last =
      action === 'reject' ||
      !approval.steps.some(
        (s) => s.id !== step.id && (s.stepNumber > approval.currentStep || s.status === 'pending'),
      );
    let next: NextLevel | null = null;
    if (last && this.records) {
      const outcome = action === 'approve' ? 'approved' : 'rejected';
      next = await this.records.apply(approval, outcome, caller, comments);
    }

    // Update step
    if (permissionOf(step.approverId)) {
      step.metadata = { ...(step.metadata ?? {}), routedTo: step.approverId };
      step.approverId = userId;
    }
    step.status = action === 'approve' ? 'approved' : 'rejected';
    step.decidedAt = new Date();
    step.comments = comments ?? '';
    await this.stepRepository.save(step);

    if (next) {
      const level = this.stepRepository.create({
        approvalId: approval.id,
        approverId: next.approverId,
        stepNumber: approval.currentStep + 1,
        status: 'pending',
      });
      approval.steps.push(await this.stepRepository.save(level));
    }

    // Check if we need to move to next step or complete workflow
    if (action === 'reject') {
      approval.status = 'rejected';
      approval.completedAt = new Date();
      await this.approvalRepository.save(approval);

      // Emit rejection event
      await this.eventBusService.emit<ApprovalEventPayload>(WorkflowEventType.APPROVAL_REJECTED, {
        approvalId: approval.id,
        entityType: approval.approvalType,
        entityId: approval.referenceId,
        entityNumber: approval.referenceId,
        requiredApprovers: [userId],
        currentLevel: approval.currentStep,
        maxLevel: 0,
        decision: 'rejected',
        comments,
        userId,
        requesterId: approval.createdBy,
      });
    } else {
      // Check if all steps in current sequence are approved
      const allCurrentApproved = currentSteps.every((s) =>
        s.id === step.id ? true : s.status === 'approved',
      );

      if (allCurrentApproved) {
        // Check if there are more steps
        const nextStepNumber = approval.currentStep + 1;
        const nextSteps = approval.steps.filter((s) => s.stepNumber === nextStepNumber);

        if (nextSteps.length > 0) {
          approval.currentStep = nextStepNumber;
          await this.eventBusService.emit<ApprovalEventPayload>(
            WorkflowEventType.APPROVAL_LEVEL_APPROVED,
            {
              approvalId: approval.id,
              entityType: approval.approvalType,
              entityId: approval.referenceId,
              entityNumber: approval.referenceId,
              requiredApprovers:
                next?.notify ??
                nextSteps.filter((s) => s.status === 'pending').map((s) => s.approverId),
              currentLevel: nextStepNumber,
              maxLevel: new Set(approval.steps.map((s) => s.stepNumber)).size,
              userId,
              requesterId: approval.createdBy,
            },
          );
        } else {
          approval.status = 'approved';
          approval.completedAt = new Date();

          // Emit approval granted event
          await this.eventBusService.emit<ApprovalEventPayload>(
            WorkflowEventType.APPROVAL_GRANTED,
            {
              approvalId: approval.id,
              entityType: approval.approvalType,
              entityId: approval.referenceId,
              entityNumber: approval.referenceId,
              requiredApprovers: [userId],
              currentLevel: approval.currentStep,
              maxLevel: 0,
              decision: 'approved',
              comments,
              userId,
              requesterId: approval.createdBy,
            },
          );
        }
        await this.approvalRepository.save(approval);
      }
    }

    return this.getApproval(approvalId);
  }

  /**
   * Delegate (reassign) the current pending approval step to another user.
   * Reassigns the pending step at the current level and records the
   * delegation trail in the step's `metadata` jsonb column (no schema change).
   */
  async delegate(
    approvalId: string,
    caller: ApprovalCaller,
    toUserId: string,
    reason?: string,
    fromUserId?: string,
  ): Promise<WorkflowApproval> {
    const target = (toUserId ?? '').trim();
    if (!target) {
      throw new BadRequestException('toUserId is required');
    }
    if (!USER_ID.test(target)) {
      throw new BadRequestException('toUserId must be a user id');
    }
    const approval = await this.getApprovalFor(approvalId, caller);

    const pendingSteps = approval.steps.filter(
      (s) => s.stepNumber === approval.currentStep && s.status === 'pending',
    );
    if (pendingSteps.length === 0) {
      throw new NotFoundException(`No pending step to delegate for approval ${approvalId}`);
    }

    // An approver hands on their own pending step. A company administrator
    // (ADMIN_EDIT) may reassign any pending step, e.g. for someone on leave.
    const mine = callerIds(caller);
    const admin = isApprovalAdmin(caller, 'ADMIN_EDIT');
    const step =
      pendingSteps.find((s) => mine.includes(s.approverId)) ??
      pendingSteps.find((s) => isApproverOf(s, approval, caller)) ??
      (admin
        ? (pendingSteps.find((s) => s.approverId === fromUserId) ?? pendingSteps[0])
        : undefined);
    if (!step) {
      throw new ForbiddenException('Only the assigned approver can delegate this step');
    }
    if (mine.includes(target)) {
      throw new BadRequestException('You cannot delegate a step to yourself');
    }
    if (approval.createdBy && target === approval.createdBy) {
      throw new BadRequestException('The requester cannot approve their own request');
    }
    if (pendingSteps.some((s) => s.id !== step.id && s.approverId === target)) {
      throw new BadRequestException('That user already approves at this level');
    }
    const exists = await this.dataSource.getRepository(User).count({ where: { id: target } });
    if (!exists) {
      throw new NotFoundException('User not found');
    }

    // Whoever gets it must be allowed to decide on the record itself.
    await this.records?.assertMayDecide(approval, target);

    const previousApproverId = step.approverId;
    step.approverId = target;
    step.metadata = {
      ...(step.metadata ?? {}),
      delegatedFrom: previousApproverId,
      delegatedBy: caller.id ?? previousApproverId,
      delegatedAt: new Date().toISOString(),
      delegationReason: reason ?? null,
    };
    await this.stepRepository.save(step);

    await this.eventBusService.emit<ApprovalEventPayload>(WorkflowEventType.APPROVAL_ROUTED, {
      approvalId: approval.id,
      entityType: approval.approvalType,
      entityId: approval.referenceId,
      entityNumber: approval.referenceId,
      requiredApprovers: [target],
      currentLevel: approval.currentStep,
      maxLevel: new Set(approval.steps.map((s) => s.stepNumber)).size,
      reason,
      userId: caller.id ?? previousApproverId,
      requesterId: approval.createdBy,
    });

    this.logger.log(
      `Approval ${approvalId} step ${step.stepNumber} delegated from ${previousApproverId} to ${target}`,
    );

    return this.getApproval(approvalId);
  }

  /** An approval the caller may see (participant or administrator); others get 404. */
  async getApprovalFor(id: string, caller: ApprovalCaller | undefined): Promise<WorkflowApproval> {
    const approval = await this.getApproval(id);
    if (!canSeeApproval(approval, caller)) {
      throw new NotFoundException(`Approval ${id} not found`);
    }
    return approval;
  }

  async getApproval(id: string): Promise<WorkflowApproval> {
    const approval = await this.approvalRepository.findOne({
      where: { id },
      relations: ['steps'],
    });
    if (!approval) {
      throw new NotFoundException(`Approval ${id} not found`);
    }
    return approval;
  }

  /**
   * Approvals for a list: scope 'mine' is what the user raised (createdBy),
   * 'to_me' what waits on the user at its current step, 'all' everything in
   * the company. Newest first, at most 500.
   */
  async listApprovals(
    userIds: string[],
    filters: { scope?: 'mine' | 'to_me' | 'all'; status?: string; approvalType?: string } = {},
    visibleTo?: ApprovalCaller,
  ): Promise<WorkflowApproval[]> {
    const where: Record<string, unknown> = {};
    if (filters.status) {
      where.status = filters.status;
    }
    if (filters.approvalType) {
      where.approvalType = filters.approvalType;
    }
    const ids = userIds.filter(Boolean);
    if (filters.scope === 'mine') {
      if (!ids.length) {
        return [];
      }
      where.createdBy = In(ids);
    }
    const rows = await this.approvalRepository.find({
      where,
      relations: ['steps'],
      order: { createdAt: 'DESC' },
      take: 500,
    });
    // 'all' is the whole company for administrators; anyone else sees the
    // approvals they raised or take part in.
    if (filters.scope !== 'to_me') {
      return visibleTo ? rows.filter((a) => canSeeApproval(a, visibleTo)) : rows;
    }
    return rows.filter(
      (a) =>
        ['pending', 'in_review'].includes(a.status) &&
        (a.steps ?? []).some(
          (st) =>
            st.stepNumber === a.currentStep &&
            st.status === 'pending' &&
            (ids.includes(st.approverId) || (!!visibleTo && isApproverOf(st, a, visibleTo))),
        ),
    );
  }

  async getApprovalHistory(
    referenceId: string,
    approvalType: string,
    visibleTo?: ApprovalCaller,
  ): Promise<WorkflowApproval[]> {
    const rows = await this.approvalRepository.find({
      where: { referenceId, approvalType },
      relations: ['steps'],
      order: { createdAt: 'DESC' },
    });
    return visibleTo ? rows.filter((a) => canSeeApproval(a, visibleTo)) : rows;
  }

  /**
   * List attachments for an approval's underlying document.
   * The approval's referenceId points at the WorkflowDocument being approved;
   * we return matching document records (the "attachments" the reviewer sees).
   * No file storage is implemented here — this only reads existing records.
   */
  async getAttachments(approvalId: string, caller?: ApprovalCaller): Promise<WorkflowDocument[]> {
    const approval = caller
      ? await this.getApprovalFor(approvalId, caller)
      : await this.getApproval(approvalId);
    // The document under review (referenceId) plus files added to the approval.
    const qb = this.documentRepository
      .createQueryBuilder('doc')
      .where("doc.metadata ->> 'approvalId' = :approvalId", { approvalId: approval.id });
    if (approval.referenceId && USER_ID.test(approval.referenceId)) {
      qb.orWhere('doc.id = :ref', { ref: approval.referenceId });
    }
    return qb.orderBy('doc.uploadedAt', 'DESC').getMany();
  }

  /**
   * Attach an uploaded document to an approval.
   *
   * Persists a WorkflowDocument for the uploaded file and links it to the
   * approval via `referenceId` (the same field `getAttachments` reads from),
   * so the newly uploaded file immediately appears in the approval's
   * attachment list. File storage is mocked (see DocumentService); the record
   * carries fileName/fileUrl/mimeType/fileSize.
   */
  async addAttachment(
    approvalId: string,
    file: any,
    userId?: string,
    documentType = 'approval-attachment',
    caller?: ApprovalCaller,
  ): Promise<WorkflowDocument> {
    if (!file) {
      throw new BadRequestException('File is required');
    }
    const approval = await this.getApproval(approvalId);
    if (caller && !isParticipant(approval, caller) && !isApprovalAdmin(caller, 'ADMIN_EDIT')) {
      throw new NotFoundException(`Approval ${approvalId} not found`);
    }

    const { fileUrl } = await this.attachments.storeForRecord(
      file,
      'workflow-approval',
      approvalId,
      userId ?? null,
    );

    const document = this.documentRepository.create({
      projectId: approval.projectId,
      documentType,
      fileName: file.originalname,
      fileUrl,
      fileSize: file.size,
      mimeType: file.mimetype,
      version: '1.0',
      status: 'draft',
      uploadedBy: userId ?? approval.createdBy,
      metadata: { approvalId },
    });
    // Linked through metadata.approvalId: referenceId keeps pointing at
    // the record under review, so an attachment can't replace it.
    const saved = await this.documentRepository.save(document);

    this.logger.log(`Attachment ${saved.id} added to approval ${approvalId}`);
    return saved;
  }

  /**
   * List comments for an approval, newest first.
   */
  async getComments(approvalId: string, caller?: ApprovalCaller): Promise<ApprovalComment[]> {
    // Validate the approval exists (and is visible) so callers get a 404 for bad ids.
    if (caller) {
      await this.getApprovalFor(approvalId, caller);
    } else {
      await this.getApproval(approvalId);
    }
    return this.commentRepository.find({
      where: { approvalId },
      order: { createdAt: 'ASC' },
    });
  }

  /**
   * Add a comment to an approval.
   */
  async addComment(
    approvalId: string,
    body: string,
    authorId?: string,
    authorName?: string,
    caller?: ApprovalCaller,
  ): Promise<ApprovalComment> {
    if (!body || !body.trim()) {
      throw new BadRequestException('Comment body is required');
    }
    if (caller) {
      const approval = await this.getApproval(approvalId);
      if (!isParticipant(approval, caller) && !isApprovalAdmin(caller, 'ADMIN_EDIT')) {
        throw new NotFoundException(`Approval ${approvalId} not found`);
      }
    } else {
      await this.getApproval(approvalId);
    }
    const comment = this.commentRepository.create({
      approvalId,
      body: body.trim(),
      authorId: authorId ?? undefined,
      authorName: authorName ?? undefined,
    });
    return this.commentRepository.save(comment);
  }
}
