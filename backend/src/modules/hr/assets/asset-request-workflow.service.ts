import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Like, Repository } from 'typeorm';
import { nextDocumentNumber } from '../../../common/numbering/document-sequence';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { AssetAllocation } from '../entities/asset-allocation.entity';
import { AssetRequest } from '../entities/asset-request.entity';
import { AssetCustodyService } from './asset-custody.service';

const actor = () => TenantContext.current()?.username ?? 'system';
const today = () => new Date().toISOString().slice(0, 10);
const norm = (s?: string | null) =>
  String(s ?? '')
    .trim()
    .toLowerCase();

/**
 * An employee's asset request: pending -> approved (or rejected with a
 * reason) -> fulfilled once as many assets as requested have been allocated
 * to the requester. Each allocation goes through asset custody, so only an
 * available, tagged, undamaged asset can be handed over.
 */
@Injectable()
export class AssetRequestWorkflowService {
  constructor(
    @InjectRepository(AssetRequest) private readonly requests: Repository<AssetRequest>,
    @InjectRepository(AssetAllocation) private readonly allocations: Repository<AssetAllocation>,
    private readonly custody: AssetCustodyService,
  ) {}

  private async get(id: string): Promise<AssetRequest> {
    const r = await this.requests.findOne({ where: { id } });
    if (!r) throw new NotFoundException('Asset request not found');
    return r;
  }

  private async transition(
    id: string,
    from: string[],
    patch: Partial<AssetRequest>,
  ): Promise<AssetRequest> {
    const res = await this.requests
      .createQueryBuilder()
      .update(AssetRequest)
      .set(patch as any)
      .where('id = :id', { id })
      .andWhere('LOWER(status) IN (:...from)', { from })
      .execute();
    if (!res.affected)
      throw new ConflictException('The request changed in the meantime; reload it');
    return this.get(id);
  }

  async create(dto: {
    requester: string;
    employeeCode?: string;
    department?: string;
    designation?: string;
    assetCategory: string;
    assetName?: string;
    quantity?: number;
    priority?: string;
    purpose: string;
  }): Promise<AssetRequest> {
    const companyId = TenantContext.companyId();
    if (!companyId) throw new BadRequestException('No company selected');
    const requestId = await nextDocumentNumber(this.requests, 'requestId', {
      prefix: `AR-${new Date().getFullYear()}-`,
      width: 5,
    });
    return this.requests.save(
      this.requests.create({
        companyId,
        requestId,
        requestDate: today(),
        requester: dto.requester.trim(),
        employeeCode: dto.employeeCode,
        department: dto.department,
        designation: dto.designation,
        assetCategory: dto.assetCategory,
        assetName: dto.assetName,
        quantity: dto.quantity ?? 1,
        priority: dto.priority ?? 'medium',
        purpose: dto.purpose.trim(),
        status: 'pending',
      } as Partial<AssetRequest>),
    );
  }

  async approve(id: string, remarks?: string): Promise<AssetRequest> {
    const r = await this.get(id);
    if (norm(r.status) !== 'pending')
      throw new BadRequestException(
        `The request is ${r.status}; only a pending request is approved`,
      );
    return this.transition(id, ['pending'], {
      status: 'approved',
      approver: actor(),
      approvalDate: today(),
      remarks: remarks?.trim() || r.remarks,
    } as any);
  }

  async reject(id: string, reason: string): Promise<AssetRequest> {
    const r = await this.get(id);
    if (!['pending', 'approved'].includes(norm(r.status)))
      throw new BadRequestException(`The request is ${r.status}`);
    if (!reason?.trim()) throw new BadRequestException('Say why the request is rejected');
    return this.transition(id, ['pending', 'approved'], {
      status: 'rejected',
      approver: actor(),
      approvalDate: today(),
      remarks: reason.trim(),
    } as any);
  }

  private tag(r: AssetRequest) {
    return `Request ${r.requestId ?? r.id}`;
  }

  async allocated(id: string): Promise<AssetAllocation[]> {
    const r = await this.get(id);
    return this.allocations.find({
      where: { remarks: Like(`${this.tag(r)}%`) },
      order: { createdAt: 'ASC' } as any,
    });
  }

  /** Hand one available asset to the requester; the request is fulfilled when all are handed over. */
  async fulfil(
    id: string,
    dto: {
      assetItemId: string;
      expectedReturnDate?: string;
      fulfilledDate?: string;
      notes?: string;
    },
  ): Promise<{ request: AssetRequest; handedOver: number }> {
    // One transaction with the request row locked: the status / quantity check,
    // the custody allocation and the final transition commit or roll back
    // together, so concurrent handovers or a rejection cannot over-allocate.
    const handedOver = await this.requests.manager.transaction(async (m) => {
      const r = await m
        .getRepository(AssetRequest)
        .findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!r) throw new NotFoundException('Asset request not found');
      if (norm(r.status) !== 'approved')
        throw new BadRequestException(
          `The request is ${r.status}; approve it before handing over assets`,
        );
      if (!r.requester) throw new BadRequestException('The request has no requester');
      const allocs = m.getRepository(AssetAllocation);
      const tagged = { remarks: Like(`${this.tag(r)}%`) };
      const needed = Math.max(Number(r.quantity ?? 1), 1);
      if ((await allocs.count({ where: tagged })) >= needed)
        throw new ConflictException('Every requested asset has already been handed over');
      await this.custody.allocate(
        dto.assetItemId,
        {
          employeeName: r.requester,
          employeeCode: r.employeeCode ?? undefined,
          department: r.department ?? undefined,
          designation: r.designation ?? undefined,
          expectedReturnDate: dto.expectedReturnDate,
          remarks: [`${this.tag(r)}: ${r.purpose ?? ''}`.trim(), dto.notes?.trim()]
            .filter(Boolean)
            .join('\n'),
        },
        m,
      );
      const count = await allocs.count({ where: tagged });
      if (count >= needed) {
        await m.getRepository(AssetRequest).update({ id }, {
          status: 'fulfilled',
          fulfillmentDate: dto.fulfilledDate?.slice(0, 10) || today(),
          ...(dto.notes?.trim() ? { remarks: dto.notes.trim() } : {}),
        } as any);
      }
      return count;
    });
    return { request: await this.get(id), handedOver };
  }
}
