import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PendingApprovalItem } from '../entities/pending-approval-item.entity';

@Injectable()
export class PendingApprovalItemService {
  constructor(
    @InjectRepository(PendingApprovalItem)
    private readonly pendingApprovalRepository: Repository<PendingApprovalItem>,
  ) {}

  async create(
    companyId: string,
    data: Partial<PendingApprovalItem>,
  ): Promise<PendingApprovalItem> {
    const item = this.pendingApprovalRepository.create({ ...data, companyId });
    return this.pendingApprovalRepository.save(item);
  }

  async findAll(
    companyId: string,
    filters?: { status?: string; priority?: string },
  ): Promise<PendingApprovalItem[]> {
    const query = this.pendingApprovalRepository
      .createQueryBuilder('item')
      .where('item.companyId = :companyId', { companyId })
      .orderBy('item.createdAt', 'DESC');

    if (filters?.status) {
      query.andWhere('item.status = :status', { status: filters.status });
    }
    if (filters?.priority) {
      query.andWhere('item.priority = :priority', {
        priority: filters.priority,
      });
    }

    return query.getMany();
  }

  async findOne(companyId: string, id: string): Promise<PendingApprovalItem> {
    const item = await this.pendingApprovalRepository.findOne({
      where: { id, companyId },
    });
    if (!item) {
      throw new NotFoundException(`Pending approval with ID ${id} not found`);
    }
    return item;
  }

  async update(
    companyId: string,
    id: string,
    data: Partial<PendingApprovalItem>,
  ): Promise<PendingApprovalItem> {
    const item = await this.findOne(companyId, id);
    if (data.status !== undefined && data.status !== item.status) {
      throw new BadRequestException('Approve or reject through the decision action');
    }
    Object.assign(item, data);
    return this.pendingApprovalRepository.save(item);
  }

  async delete(companyId: string, id: string): Promise<void> {
    const item = await this.findOne(companyId, id);
    await this.pendingApprovalRepository.remove(item);
  }

  /**
   * Approve or reject the current step. Approving the last step approves the
   * item; approving an earlier one moves it to the next step. A rejection at
   * any step rejects it. Only pending items can be decided, and never by the
   * person who requested them. Every decision is kept in payload.history.
   * The item is locked while it is decided, so two concurrent decisions are
   * applied one after the other (the second sees the first's outcome).
   */
  async decide(
    companyId: string,
    id: string,
    decision: 'approve' | 'reject',
    comments?: string,
  ): Promise<PendingApprovalItem> {
    return this.pendingApprovalRepository.manager.transaction(async (m) => {
      const repo = m.getRepository(PendingApprovalItem);
      const item = await repo.findOne({
        where: { id, companyId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!item) {
        throw new NotFoundException(`Pending approval with ID ${id} not found`);
      }
      if ((item.status ?? 'pending') !== 'pending') {
        throw new BadRequestException(`This approval is already ${item.status}`);
      }
      if (decision === 'reject' && !comments?.trim()) {
        throw new BadRequestException('A reason is required to reject');
      }
      assertNotOwnRecord(item as unknown as Record<string, unknown>);
      const actor = TenantContext.current();
      const by = actor?.username ?? actor?.userId ?? 'system';
      const total = Math.max(1, Number(item.totalSteps ?? 1));
      const current = Math.min(Math.max(1, Number(item.currentStep ?? 1)), total);
      const history = Array.isArray(item.payload?.history)
        ? [...(item.payload.history as unknown[])]
        : [];
      history.push({
        decision,
        step: current,
        stepName: item.step ?? null,
        by,
        at: new Date().toISOString(),
        comments: comments?.trim() || null,
      });
      item.payload = { ...(item.payload ?? {}), history };
      if (decision === 'reject') {
        item.status = 'rejected';
      } else if (current < total) {
        item.currentStep = current + 1;
        item.step = `Step ${current + 1} of ${total}`;
      } else {
        item.status = 'approved';
      }
      return repo.save(item);
    });
  }
}
