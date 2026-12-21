import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { PmResourceRequest } from '../entities/pm-resource-request.entity';
import { PmResourceAllocationEntity } from '../entities/pm-resource-allocation.entity';
import {
  ApprovePmResourceRequestDto,
  CreatePmResourceRequestDto,
  RESOURCE_REQUEST_PRIORITIES,
  UpdatePmResourceRequestDto,
} from '../dto/pm-resource-request.dto';
import { companyOr, TenantContext } from '../../../common/tenancy/tenant-context';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';

const actor = () =>
  TenantContext.current()?.username ?? TenantContext.current()?.userId ?? 'system';

const day = (s?: string | null) => {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};

/**
 * Resource requests: a project asks for a resource (pending), another user
 * approves it by naming who is assigned, which creates the resource
 * allocation, or rejects it with a reason. Only pending requests can be
 * edited, approved or rejected; a requester can withdraw (delete) a pending one.
 */
@Injectable()
export class PmResourceRequestsService {
  constructor(
    @InjectRepository(PmResourceRequest)
    private readonly repo: Repository<PmResourceRequest>,
  ) {}

  private clean(dto: CreatePmResourceRequestDto) {
    // The company, requester and status are never taken from the client.
    const { companyId: _c, status: _s, requestedBy: _r, ...rest } = dto;
    if (rest.priority) {
      rest.priority = rest.priority.toLowerCase();
      if (!(RESOURCE_REQUEST_PRIORITIES as readonly string[]).includes(rest.priority)) {
        throw new BadRequestException(
          `priority must be one of ${RESOURCE_REQUEST_PRIORITIES.join(', ')}`,
        );
      }
    }
    const s = day(rest.startDate);
    const e = day(rest.endDate);
    if (rest.startDate && !s) throw new BadRequestException('startDate is not a date');
    if (rest.endDate && !e) throw new BadRequestException('endDate is not a date');
    if (s && e && e < s) throw new BadRequestException('endDate is before startDate');
    return rest;
  }

  async create(dto: CreatePmResourceRequestDto): Promise<PmResourceRequest> {
    const data = this.clean(dto);
    if (!data.resourceType && !data.role) {
      throw new BadRequestException('Say what is requested (resourceType or role)');
    }
    return this.repo.save(
      this.repo.create({
        ...data,
        companyId: companyOr(undefined, 'default'),
        status: 'pending',
        requestedBy: actor(),
      }),
    );
  }

  async findAll(filters?: { projectId?: string; status?: string }): Promise<PmResourceRequest[]> {
    const where: Record<string, any> = {};
    if (filters?.projectId) where.projectId = filters.projectId;
    if (filters?.status) where.status = filters.status.toLowerCase();
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<PmResourceRequest> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Resource request ${id} not found`);
    return row;
  }

  /**
   * Runs fn on the request read under a row write lock and checked to be
   * pending, inside one transaction. Every state transition (edit, approve,
   * reject, withdraw) goes through here, so they serialize: a second approval
   * or a racing rejection sees the committed status and is refused.
   */
  private withPending<T>(
    id: string,
    what: string,
    fn: (row: PmResourceRequest, em: EntityManager) => Promise<T>,
  ): Promise<T> {
    return this.repo.manager.transaction(async (em) => {
      const row = await em
        .getRepository(PmResourceRequest)
        .findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!row) throw new NotFoundException(`Resource request ${id} not found`);
      if (row.status !== 'pending') {
        throw new BadRequestException(
          `Only a pending request can be ${what} (this one is ${row.status})`,
        );
      }
      return fn(row, em);
    });
  }

  async update(id: string, dto: UpdatePmResourceRequestDto): Promise<PmResourceRequest> {
    const data = this.clean(dto);
    return this.withPending(id, 'edited', (row, em) => {
      Object.assign(row, data);
      return em.save(row);
    });
  }

  /** Approve: assign a named resource and create the allocation, in one transaction. */
  async approve(id: string, dto: ApprovePmResourceRequestDto): Promise<PmResourceRequest> {
    return this.withPending(id, 'approved', async (row, em) => {
      assertNotOwnRecord({ requestedBy: row.requestedBy });
      const allocation = await em.save(
        em.create(PmResourceAllocationEntity, {
          companyId: row.companyId,
          resourceId: dto.resourceId || undefined,
          resourceName: dto.resourceName.trim(),
          role: row.role || row.resourceType,
          projectId: row.projectId,
          projectName: row.projectName,
          projectPhase: row.resourceType,
          startDate: row.startDate,
          endDate: row.endDate,
          allocation: dto.allocationPercentage ?? row.allocationPercentage ?? 100,
          allocatedHours: dto.allocatedHours ?? 0,
          status: 'active',
          requestId: row.id,
        }),
      );
      Object.assign(row, {
        status: 'approved',
        resourceId: dto.resourceId || null,
        resourceName: dto.resourceName.trim(),
        allocationId: allocation.id,
        approvedBy: actor(),
        approvedAt: new Date(),
      });
      return em.save(row);
    });
  }

  async reject(id: string, reason: string): Promise<PmResourceRequest> {
    return this.withPending(id, 'rejected', (row, em) => {
      Object.assign(row, {
        status: 'rejected',
        rejectedBy: actor(),
        rejectedAt: new Date(),
        rejectionReason: reason.trim(),
      });
      return em.save(row);
    });
  }

  async remove(id: string): Promise<void> {
    await this.withPending(id, 'withdrawn', async (row, em) => {
      await em.remove(row);
    });
  }
}
