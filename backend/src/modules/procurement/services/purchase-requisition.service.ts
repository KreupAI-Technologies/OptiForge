import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { nextPurchaseRequisitionNumber } from '../../../common/numbering';
import {
  CreatePurchaseRequisitionDto,
  UpdatePurchaseRequisitionDto,
  PurchaseRequisitionResponseDto,
} from '../dto';
import { PurchaseRequisition, PRStatus } from '../entities/purchase-requisition.entity';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';

/** Who is acting: the signed-in user, falling back to what the caller passed (jobs, tests). */
function actor(fallbackId?: string, fallbackName?: string): { id: string; name: string } {
  const ctx = TenantContext.current();
  const id = ctx?.userId || fallbackId || '';
  return { id, name: ctx?.username || fallbackName || id };
}

@Injectable()
export class PurchaseRequisitionService {
  constructor(
    @InjectRepository(PurchaseRequisition)
    private readonly prRepository: Repository<PurchaseRequisition>,
  ) {}

  async create(createDto: CreatePurchaseRequisitionDto): Promise<PurchaseRequisitionResponseDto> {
    // Calculate total amount
    const totalAmount = createDto.items.reduce((sum, item) => sum + item.estimatedTotal, 0);

    // PR-YYYYMM-NNNNN under a lock (it used to be count(*)+1 across all
    // months, which repeats numbers after a delete and under concurrency).
    const savedPR = await this.prRepository.manager.transaction(async (m) => {
      const prNumber = await nextPurchaseRequisitionNumber(m);
      const me = actor(createDto.requesterId, createDto.requesterName);
      const pr = m.getRepository(PurchaseRequisition).create({
        ...createDto,
        requesterId: createDto.requesterId || me.id,
        requesterName: createDto.requesterName || me.name,
        createdBy: me.id || undefined,
        prNumber,
        totalAmount,
        status: PRStatus.DRAFT,
      });
      return m.getRepository(PurchaseRequisition).save(pr);
    });
    return this.mapToResponse(savedPR);
  }

  async findAll(filters?: any): Promise<PurchaseRequisitionResponseDto[]> {
    const query = this.prRepository.createQueryBuilder('pr');

    if (filters?.status) {
      query.andWhere('pr.status = :status', { status: filters.status });
    }

    if (filters?.requesterId) {
      query.andWhere('pr.requesterId = :requesterId', { requesterId: filters.requesterId });
    }

    if (filters?.department) {
      query.andWhere('pr.department = :department', { department: filters.department });
    }

    if (filters?.fromDate) {
      query.andWhere('pr.prDate >= :fromDate', { fromDate: filters.fromDate });
    }

    if (filters?.toDate) {
      query.andWhere('pr.prDate <= :toDate', { toDate: filters.toDate });
    }

    if (filters?.priority) {
      query.andWhere('pr.priority = :priority', { priority: filters.priority });
    }

    if (filters?.search) {
      query.andWhere(
        '(pr.prNumber ILIKE :q OR pr.purpose ILIKE :q OR pr.requesterName ILIKE :q OR pr.department ILIKE :q)',
        { q: `%${filters.search}%` },
      );
    }

    query.orderBy('pr.createdAt', 'DESC');

    const prs = await query.getMany();
    return prs.map((pr) => this.mapToResponse(pr));
  }

  async findOne(id: string): Promise<PurchaseRequisitionResponseDto> {
    const pr = await this.prRepository.findOne({ where: { id } });
    if (!pr) {
      throw new NotFoundException(`Purchase Requisition with ID ${id} not found`);
    }
    return this.mapToResponse(pr);
  }

  async update(
    id: string,
    updateDto: UpdatePurchaseRequisitionDto,
  ): Promise<PurchaseRequisitionResponseDto> {
    const pr = await this.prRepository.findOne({ where: { id } });
    if (!pr) {
      throw new NotFoundException(`Purchase Requisition with ID ${id} not found`);
    }

    if (pr.status !== PRStatus.DRAFT && pr.status !== PRStatus.REJECTED && !pr.infoRequested) {
      throw new BadRequestException(
        'Only draft, rejected or returned-for-information PRs can be updated',
      );
    }
    if (pr.status === PRStatus.REJECTED) {
      // Editing a rejected requisition reopens it as a draft to resubmit.
      pr.status = PRStatus.DRAFT;
      pr.rejectedBy = null as unknown as string;
      pr.rejectedAt = null as unknown as Date;
      pr.rejectionReason = null as unknown as string;
    }
    pr.updatedBy = actor().id || pr.updatedBy;

    // Recalculate total if items changed
    if (updateDto.items) {
      const totalAmount = updateDto.items.reduce((sum, item) => sum + item.estimatedTotal, 0);
      (updateDto as any).totalAmount = totalAmount;
    }

    // An edit screen sends the details it shows; the others stay.
    const customFields = updateDto.customFields
      ? { ...pr.customFields, ...updateDto.customFields }
      : pr.customFields;
    Object.assign(pr, updateDto, { customFields });
    const updatedPR = await this.prRepository.save(pr);
    return this.mapToResponse(updatedPR);
  }

  async remove(id: string): Promise<void> {
    const pr = await this.prRepository.findOne({ where: { id } });
    if (!pr) {
      throw new NotFoundException(`Purchase Requisition with ID ${id} not found`);
    }

    if (pr.status !== PRStatus.DRAFT) {
      throw new BadRequestException('Only draft PRs can be deleted');
    }

    await this.prRepository.remove(pr);
  }

  async submit(id: string): Promise<PurchaseRequisitionResponseDto> {
    const pr = await this.prRepository.findOne({ where: { id } });
    if (!pr) {
      throw new NotFoundException(`Purchase Requisition with ID ${id} not found`);
    }

    if (pr.status !== PRStatus.DRAFT && !(pr.status === PRStatus.SUBMITTED && pr.infoRequested)) {
      throw new BadRequestException('Only draft PRs can be submitted');
    }
    if (!pr.items?.length) {
      throw new BadRequestException('Add at least one item before submitting');
    }

    pr.status = PRStatus.SUBMITTED;
    pr.infoRequested = false;
    const updatedPR = await this.prRepository.save(pr);
    return this.mapToResponse(updatedPR);
  }

  async approve(
    id: string,
    approverData: { approvedBy?: string; approverName?: string; notes?: string } = {},
  ): Promise<PurchaseRequisitionResponseDto> {
    const pr = await this.prRepository.findOne({ where: { id } });
    if (!pr) {
      throw new NotFoundException(`Purchase Requisition with ID ${id} not found`);
    }

    if (pr.status !== PRStatus.SUBMITTED) {
      throw new BadRequestException('Only submitted PRs can be approved');
    }

    if (pr.infoRequested) {
      throw new BadRequestException(
        'Information was requested on this PR; the requester must resubmit it first',
      );
    }

    assertNotOwnRecord(pr as unknown as Record<string, unknown>);
    const me = actor(approverData.approvedBy, approverData.approverName);
    pr.status = PRStatus.APPROVED;
    pr.isApproved = true;
    pr.approvedBy = me.id;
    pr.approverName = me.name;
    pr.approvedAt = new Date();
    pr.approvalNotes = approverData.notes || '';

    const updatedPR = await this.prRepository.save(pr);
    return this.mapToResponse(updatedPR);
  }

  async reject(
    id: string,
    rejectionData: { rejectedBy?: string; reason: string },
  ): Promise<PurchaseRequisitionResponseDto> {
    const pr = await this.prRepository.findOne({ where: { id } });
    if (!pr) {
      throw new NotFoundException(`Purchase Requisition with ID ${id} not found`);
    }

    if (pr.status !== PRStatus.SUBMITTED) {
      throw new BadRequestException('Only submitted PRs can be rejected');
    }

    if (!rejectionData?.reason) {
      throw new BadRequestException('A rejection reason is required');
    }

    pr.status = PRStatus.REJECTED;
    pr.rejectedBy = actor(rejectionData.rejectedBy).id;
    pr.rejectedAt = new Date();
    pr.rejectionReason = rejectionData.reason;

    const updatedPR = await this.prRepository.save(pr);
    return this.mapToResponse(updatedPR);
  }

  async requestInfo(
    id: string,
    infoData: { message: string; requestedBy?: string },
  ): Promise<PurchaseRequisitionResponseDto> {
    const pr = await this.prRepository.findOne({ where: { id } });
    if (!pr) {
      throw new NotFoundException(`Purchase Requisition with ID ${id} not found`);
    }

    if (!infoData?.message) {
      throw new BadRequestException('message is required');
    }

    if (pr.status !== PRStatus.SUBMITTED) {
      throw new BadRequestException('Information can only be requested on a submitted PR');
    }

    pr.infoRequested = true;
    pr.infoRequestedBy = actor(infoData.requestedBy).id;
    pr.infoRequestMessage = infoData.message;
    pr.infoRequestedAt = new Date();

    const updatedPR = await this.prRepository.save(pr);
    return this.mapToResponse(updatedPR);
  }

  async cancel(id: string, reason?: string): Promise<PurchaseRequisitionResponseDto> {
    const pr = await this.prRepository.findOne({ where: { id } });
    if (!pr) {
      throw new NotFoundException(`Purchase Requisition with ID ${id} not found`);
    }
    const cancellable = [PRStatus.DRAFT, PRStatus.SUBMITTED, PRStatus.APPROVED, PRStatus.REJECTED];
    if (!cancellable.includes(pr.status)) {
      throw new BadRequestException(`A PR that is ${pr.status} cannot be cancelled`);
    }
    pr.status = PRStatus.CANCELLED;
    if (reason) {
      pr.notes = [pr.notes, `Cancelled: ${reason}`].filter(Boolean).join('\n');
    }
    pr.updatedBy = actor().id || pr.updatedBy;
    return this.mapToResponse(await this.prRepository.save(pr));
  }

  async pendingApprovals(): Promise<PurchaseRequisitionResponseDto[]> {
    return this.findAll({ status: PRStatus.SUBMITTED });
  }

  async departmentSummary(): Promise<{ department: string; count: number; totalValue: number }[]> {
    const rows: { department: string | null; count: string; total: string | null }[] =
      await this.prRepository
        .createQueryBuilder('pr')
        .select('pr.department', 'department')
        .addSelect('COUNT(*)', 'count')
        .addSelect('SUM(pr.totalAmount)', 'total')
        .where('pr.status != :cancelled', { cancelled: PRStatus.CANCELLED })
        .groupBy('pr.department')
        .getRawMany();
    return rows.map((r) => ({
      department: r.department || 'Unassigned',
      count: Number(r.count) || 0,
      totalValue: Number(r.total) || 0,
    }));
  }

  async convertToPO(
    id: string,
    poData: { poId: string; poNumber: string },
  ): Promise<PurchaseRequisitionResponseDto> {
    const pr = await this.prRepository.findOne({ where: { id } });
    if (!pr) {
      throw new NotFoundException(`Purchase Requisition with ID ${id} not found`);
    }

    if (pr.status !== PRStatus.APPROVED) {
      throw new BadRequestException('Only approved PRs can be converted to PO');
    }

    if (!pr.purchaseOrders) {
      pr.purchaseOrders = [];
    }

    pr.purchaseOrders.push({
      poId: poData.poId,
      poNumber: poData.poNumber,
      createdAt: new Date(),
    });

    pr.status = PRStatus.FULLY_ORDERED;

    const updatedPR = await this.prRepository.save(pr);
    return this.mapToResponse(updatedPR);
  }

  private mapToResponse(pr: PurchaseRequisition): PurchaseRequisitionResponseDto {
    return {
      id: pr.id,
      prNumber: pr.prNumber,
      prDate: pr.prDate,
      requiredByDate: pr.requiredByDate,
      status: pr.status,
      priority: pr.priority,
      prType: pr.prType,
      requesterId: pr.requesterId,
      requesterName: pr.requesterName,
      budgetCode: pr.budgetCode,
      department: pr.department,
      costCenter: pr.costCenter,
      project: pr.project,
      items: pr.items,
      totalAmount: pr.totalAmount,
      purpose: pr.purpose,
      justification: pr.justification,
      isApproved: pr.isApproved,
      approvedBy: pr.approvedBy,
      approverName: pr.approverName,
      approvedAt: pr.approvedAt,
      approvalNotes: pr.approvalNotes,
      rejectedBy: pr.rejectedBy,
      rejectedAt: pr.rejectedAt,
      rejectionReason: pr.rejectionReason,
      infoRequested: pr.infoRequested,
      infoRequestMessage: pr.infoRequestMessage,
      infoRequestedAt: pr.infoRequestedAt,
      purchaseOrders: pr.purchaseOrders ?? [],
      notes: pr.notes,
      customFields: pr.customFields ?? null,
      createdBy: pr.createdBy,
      updatedBy: pr.updatedBy,
      createdAt: pr.createdAt,
      updatedAt: pr.updatedAt,
    };
  }
}
