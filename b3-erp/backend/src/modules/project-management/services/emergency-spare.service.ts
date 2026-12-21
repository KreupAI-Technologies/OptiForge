import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';
import { nextDocumentNumber } from '../../../common/numbering';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { Item } from '../../core/entities/item.entity';
import { PRPriority, PRType } from '../../procurement/entities/purchase-requisition.entity';
import { PurchaseRequisitionService } from '../../procurement/services/purchase-requisition.service';
import { Project } from '../../project/entities/project.entity';
import { ProjectSpareRequest } from '../entities/project-spare-request.entity';

export interface SpareRequestInput {
  projectId: string;
  itemId?: string;
  partCode?: string;
  partName?: string;
  quantity: number;
  uom?: string;
  urgency?: string;
  reason?: string;
}

const URGENCY = ['Low', 'Medium', 'High', 'Critical'];

/**
 * Urgent spares asked for from site: Pending Approval -> Approved (by someone
 * other than the requester; raises a draft emergency purchase requisition in
 * procurement) or Rejected with a reason.
 */
@Injectable()
export class EmergencySpareService {
  constructor(
    @InjectRepository(Project)
    private projectRepository: Repository<Project>,
    @InjectRepository(ProjectSpareRequest)
    private repo: Repository<ProjectSpareRequest>,
    private readonly moduleRef: ModuleRef,
  ) {}

  async list(projectId?: string): Promise<ProjectSpareRequest[]> {
    return this.repo.find({
      where: projectId ? { projectId } : {},
      order: { createdAt: 'DESC' },
      take: 500,
    });
  }

  async requestSpare(input: SpareRequestInput): Promise<ProjectSpareRequest> {
    const project = await this.projectRepository.findOne({ where: { id: input.projectId } });
    if (!project) throw new NotFoundException(`Project ${input.projectId} not found`);
    const quantity = Number(input.quantity);
    if (!(quantity > 0)) throw new BadRequestException('The quantity must be more than zero');
    const item = input.itemId
      ? await this.repo.manager.getRepository(Item).findOne({ where: { id: input.itemId } })
      : null;
    if (input.itemId && !item) throw new BadRequestException('That item is not in the item master');
    const partCode = item?.itemCode ?? input.partCode?.trim();
    if (!partCode) throw new BadRequestException('Name the part (item code) that is needed');
    const urgency = URGENCY.includes(String(input.urgency)) ? String(input.urgency) : 'High';
    const requestNumber = await nextDocumentNumber(this.repo, 'requestNumber', {
      prefix: 'SPR-',
      width: 5,
    });
    return this.repo.save(
      this.repo.create({
        requestNumber,
        projectId: project.id,
        itemId: item?.id ?? null,
        partCode,
        partName: item?.itemName ?? input.partName?.trim() ?? null,
        quantity,
        uom: item?.baseUOM ?? input.uom ?? null,
        urgency,
        reason: input.reason?.trim() || null,
        status: 'Pending Approval',
        requestedBy: TenantContext.current()?.username ?? null,
      }),
    );
  }

  private async pending(id: string): Promise<ProjectSpareRequest> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Spare request ${id} not found`);
    assertNotOwnRecord(row as unknown as Record<string, unknown>);
    if (row.status !== 'Pending Approval') {
      throw new BadRequestException(`Spare request ${row.requestNumber} is already ${row.status}`);
    }
    return row;
  }

  /** Approves and raises a draft emergency PR for procurement to process. */
  async approveRequest(id: string): Promise<ProjectSpareRequest> {
    const row = await this.pending(id);
    // Claim it first, so two approvers can't both raise a requisition.
    const claimed = await this.repo.update(
      { id, status: In(['Pending Approval']) },
      {
        status: 'Approved',
        approvedBy: TenantContext.current()?.username ?? null,
        decidedAt: new Date(),
      },
    );
    if (!claimed.affected) throw new ConflictException('The request changed in the meantime');
    try {
      const pr = await this.raiseRequisition(row);
      await this.repo.update(
        { id },
        { purchaseRequisitionId: pr.id, purchaseRequisitionNumber: pr.prNumber },
      );
    } catch (err) {
      await this.repo.update(
        { id },
        { status: 'Pending Approval', approvedBy: null, decidedAt: null },
      );
      throw err;
    }
    return (await this.repo.findOne({ where: { id } }))!;
  }

  private async raiseRequisition(
    row: ProjectSpareRequest,
  ): Promise<{ id: string; prNumber: string }> {
    const project = await this.projectRepository.findOne({ where: { id: row.projectId } });
    const item = row.itemId
      ? await this.repo.manager.getRepository(Item).findOne({ where: { id: row.itemId } })
      : null;
    const price = Number(item?.lastPurchasePrice || item?.standardCost || item?.averageCost || 0);
    const today = new Date().toISOString().slice(0, 10);
    return this.moduleRef.get(PurchaseRequisitionService, { strict: false }).create({
      prDate: today,
      requiredByDate: today,
      priority:
        row.urgency === 'Critical' || row.urgency === 'High' ? PRPriority.URGENT : PRPriority.HIGH,
      prType: PRType.EMERGENCY,
      requesterName: row.requestedBy ?? undefined,
      project: project?.projectCode,
      purpose: `Emergency spare ${row.requestNumber} for ${project?.name ?? 'project'}`,
      justification: row.reason ?? undefined,
      items: [
        {
          lineNumber: 1,
          itemId: row.itemId ?? '',
          itemCode: row.partCode,
          itemName: row.partName ?? row.partCode,
          description: row.reason ?? '',
          uom: row.uom ?? 'PCS',
          quantity: Number(row.quantity),
          estimatedUnitPrice: price,
          estimatedTotal: price * Number(row.quantity),
          requiredDate: today,
        },
      ],
    } as any);
  }

  async rejectRequest(id: string, reason: string): Promise<ProjectSpareRequest> {
    if (!reason?.trim()) throw new BadRequestException('Say why the request is rejected');
    await this.pending(id);
    const res = await this.repo.update(
      { id, status: In(['Pending Approval']) },
      {
        status: 'Rejected',
        approvedBy: TenantContext.current()?.username ?? null,
        decidedAt: new Date(),
        rejectionReason: reason.trim(),
      },
    );
    if (!res.affected) throw new ConflictException('The request changed in the meantime');
    return (await this.repo.findOne({ where: { id } }))!;
  }
}
