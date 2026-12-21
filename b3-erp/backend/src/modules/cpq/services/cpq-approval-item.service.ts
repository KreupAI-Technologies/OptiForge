import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { In, Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';
import { QuoteService } from './quote.service';
import { ProposalContractService } from './proposal-contract.service';
import { CPQApprovalItem } from '../entities/cpq-approval-item.entity';
import { QuoteStatus } from '../entities/quote.entity';

export interface CPQApprovalComment {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

@Injectable()
export class CPQApprovalItemService {
  constructor(
    @InjectRepository(CPQApprovalItem)
    private readonly approvalItemRepository: Repository<CPQApprovalItem>,
    @Optional() private readonly quotes?: QuoteService,
    @Optional() private readonly proposalsContracts?: ProposalContractService,
  ) {}

  async findAll(
    companyId: string,
    filters?: { category?: string; status?: string },
  ): Promise<CPQApprovalItem[]> {
    if (!companyId) {
      throw new BadRequestException('x-company-id header is required');
    }

    const query = this.approvalItemRepository
      .createQueryBuilder('item')
      .where('item.companyId = :companyId', { companyId })
      .orderBy('item.createdAt', 'DESC');

    if (filters?.category) {
      query.andWhere('item.category = :category', {
        category: filters.category,
      });
    }
    if (filters?.status) {
      query.andWhere('item.status = :status', { status: filters.status });
    }

    return query.getMany();
  }

  async findOne(companyId: string, id: string): Promise<CPQApprovalItem> {
    const item = await this.approvalItemRepository.findOne({
      where: { id, companyId },
    });
    if (!item) {
      throw new NotFoundException(`Approval item with ID ${id} not found`);
    }
    return item;
  }

  async create(companyId: string, data: Partial<CPQApprovalItem>): Promise<CPQApprovalItem> {
    if (!companyId) {
      throw new BadRequestException('x-company-id header is required');
    }
    const { status: _s, ...rest } = data;
    const item = this.approvalItemRepository.create({
      ...rest,
      companyId,
      status: 'pending',
      requestedBy: TenantContext.current()?.username ?? data.requestedBy ?? null,
    });
    return this.approvalItemRepository.save(item);
  }

  async update(
    companyId: string,
    id: string,
    data: Partial<CPQApprovalItem>,
  ): Promise<CPQApprovalItem> {
    const item = await this.findOne(companyId, id);
    // Status moves only through decide().
    const { status: _s, requestedBy: _r, payload: _p, ...rest } = data;
    Object.assign(item, rest);
    return this.approvalItemRepository.save(item);
  }

  /**
   * Decides an inbox item. Items tied to a quote, proposal or contract
   * (payload.recordId) approve or reject that record through its own
   * service, so the record's status, approver and separation-of-duties rules
   * apply. The item is claimed first (guarded on pending/escalated) so two
   * approvers can't both decide it; if the record refuses, the claim is undone.
   */
  async decide(
    companyId: string,
    id: string,
    status: CPQApprovalItem['status'],
    comment?: string,
  ): Promise<CPQApprovalItem> {
    if (!['approved', 'rejected', 'escalated'].includes(status)) {
      throw new BadRequestException('Decide approved, rejected or escalated');
    }
    const item = await this.findOne(companyId, id);
    if (status === 'rejected' && !comment?.trim()) {
      throw new BadRequestException('Give the reason for rejecting');
    }
    assertNotOwnRecord(item as unknown as Record<string, unknown>);
    const from = status === 'escalated' ? ['pending'] : ['pending', 'escalated'];
    if (!from.includes(item.status)) {
      throw new BadRequestException(`This request is already ${item.status}`);
    }
    const payload = (item.payload ?? {}) as Record<string, unknown>;
    const comments = Array.isArray(payload.comments)
      ? (payload.comments as CPQApprovalComment[])
      : [];
    const who = TenantContext.current()?.username ?? 'system';
    const nextPayload = {
      ...payload,
      decidedBy: who,
      decidedAt: new Date().toISOString(),
      comments: comment?.trim()
        ? [
            ...comments,
            {
              id: randomUUID(),
              author: who,
              text: `${status}: ${comment.trim()}`,
              createdAt: new Date().toISOString(),
            },
          ]
        : comments,
    };
    const claimed = await this.approvalItemRepository.update({ id, companyId, status: In(from) }, {
      status,
      payload: nextPayload,
    } as never);
    if (!claimed.affected) throw new ConflictException('This request changed meanwhile; reload');
    if (status !== 'escalated') {
      try {
        const stillWaiting = await this.applyToRecord(
          companyId,
          item,
          status === 'approved',
          comment,
        );
        if (stillWaiting) {
          // A sign-off under the approval matrix that leaves other approvers
          // to go: the request stays open for them.
          const { decidedBy: _d, decidedAt: _a, ...open } = nextPayload as Record<string, unknown>;
          const signedBy = Array.isArray(payload.signedOffBy)
            ? (payload.signedOffBy as string[])
            : [];
          await this.approvalItemRepository.update({ id, companyId }, {
            status: item.status,
            payload: { ...open, signedOffBy: [...signedBy, who] },
          } as never);
        }
      } catch (err) {
        await this.approvalItemRepository.update({ id, companyId }, {
          status: item.status,
          payload: item.payload,
        } as never);
        throw err;
      }
    }
    return this.findOne(companyId, id);
  }

  private async applyToRecord(
    companyId: string,
    item: CPQApprovalItem,
    approve: boolean,
    comment?: string,
  ): Promise<boolean> {
    const recordId = (item.payload as Record<string, unknown> | null)?.recordId as
      | string
      | undefined;
    if (!recordId) return false;
    const note = comment?.trim() ?? '';
    switch (item.category) {
      case 'quote':
      case 'discount':
        if (!this.quotes) return false;
        if (!approve) {
          await this.quotes.reject(companyId, recordId, note);
          return false;
        }
        return (
          (await this.quotes.approve(companyId, recordId, note || undefined)).status ===
          QuoteStatus.PENDING_APPROVAL
        );
      case 'proposal':
        if (!this.proposalsContracts) return false;
        await (approve
          ? this.proposalsContracts.approveProposal(companyId, recordId)
          : this.proposalsContracts.returnProposal(companyId, recordId, note));
        return false;
      // Legal and executive reviews are sign-offs recorded on the item; they
      // link to their quote or contract but do not move it.
      case 'legal':
      case 'executive':
        return false;
      case 'contract':
        if (!this.proposalsContracts) return false;
        await (approve
          ? this.proposalsContracts.approveContract(companyId, recordId, note || undefined)
          : this.proposalsContracts.rejectContract(companyId, recordId, note));
        return false;
    }
    return false;
  }

  async remove(companyId: string, id: string): Promise<void> {
    const item = await this.findOne(companyId, id);
    await this.approvalItemRepository.remove(item);
  }

  /**
   * Append a comment to an approval item. Comments live in the flexible
   * `payload.comments` array so no schema change is required.
   */
  async addComment(
    companyId: string,
    id: string,
    input: { text: string; author?: string },
  ): Promise<CPQApprovalItem> {
    if (!input?.text || !input.text.trim()) {
      throw new BadRequestException('Comment text is required');
    }
    const item = await this.findOne(companyId, id);
    const payload = (item.payload ?? {}) as Record<string, unknown>;
    const comments: CPQApprovalComment[] = Array.isArray(payload.comments)
      ? (payload.comments as CPQApprovalComment[])
      : [];
    comments.push({
      id: randomUUID(),
      author: TenantContext.current()?.username ?? (input.author?.trim() || 'unknown'),
      text: input.text.trim(),
      createdAt: new Date().toISOString(),
    });
    item.payload = { ...payload, comments };
    return this.approvalItemRepository.save(item);
  }
}
