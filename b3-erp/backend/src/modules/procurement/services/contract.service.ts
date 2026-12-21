import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { v4 as uuidv4 } from 'uuid';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository, LessThan, LessThanOrEqual } from 'typeorm';
import { EventBusService } from '../../workflow/services/event-bus.service';
import { WorkflowEventType } from '../../workflow/events/event-types';
import {
  VendorContract,
  ContractStatus,
  ContractLifecycleEvent,
} from '../entities/vendor-contract.entity';
import {
  AmendContractDto,
  CreateVendorContractDto,
  RenewContractDto,
  TerminateContractDto,
  UpdateVendorContractDto,
  VendorContractListQueryDto,
} from '../dto/vendor-contract.dto';
import { TenantContext } from '../../../common/tenancy/tenant-context';

const actor = (): string => TenantContext.current()?.username ?? 'system';
const day = (d: Date | string | null | undefined): string | null =>
  d ? new Date(d).toISOString().slice(0, 10) : null;
const startOfToday = (): Date => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};
const event = (
  action: ContractLifecycleEvent['action'],
  by: string,
  note?: string,
  details?: ContractLifecycleEvent['details'],
): ContractLifecycleEvent => ({
  action,
  at: new Date().toISOString(),
  by,
  ...(note ? { note } : {}),
  ...(details ? { details } : {}),
});
import { nextDocumentNumber } from '../../../common/numbering';

export interface ContractItem {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  unitPrice: number;
  currency: string;
  minimumQuantity?: number;
  maximumQuantity?: number;
  unitOfMeasure: string;
  leadTimeDays: number;
  qualitySpecs?: string;
}

export interface ContractSLA {
  id: string;
  metric: string;
  target: string;
  measurement: string;
  penalty?: string;
  bonus?: string;
}

export interface PriceRevision {
  id: string;
  revisionDate: string;
  previousPrice: number;
  newPrice: number;
  percentageChange: number;
  reason: string;
  approvedBy?: string;
  approvedAt?: string;
}

import { PurchaseOrder } from '../entities/purchase-order.entity';
import { contractInsights, type ContractInsights } from './contract-insights';
import { RunOncePerSchedule } from '../../../common/jobs/run-once-per-schedule';

@Injectable()
export class ContractService {
  constructor(
    private readonly eventBusService: EventBusService,
    @InjectRepository(VendorContract)
    private readonly contractRepository: Repository<VendorContract>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepository: Repository<PurchaseOrder>,
  ) {}

  /**
   * Register checks, spend under contract (committed POs with the vendor in
   * the contract period), renewals, audit trail. Company-scoped by the
   * tenant context.
   */
  async insights(): Promise<ContractInsights> {
    const [contracts, pos] = await Promise.all([
      this.contractRepository.find(),
      this.poRepository.find({
        where: {
          status: In([
            'Approved',
            'In Progress',
            'Partially Received',
            'Fully Received',
            'Closed',
          ] as any),
        },
        select: ['vendorId', 'poDate', 'totalAmount'],
      }),
    ]);
    return contractInsights(contracts, pos);
  }

  async create(dto: CreateVendorContractDto): Promise<VendorContract> {
    this.assertDates(dto.startDate, dto.endDate);
    const by = actor();
    const contract = this.contractRepository.create({
      ...dto,
      startDate: new Date(dto.startDate),
      endDate: new Date(dto.endDate),
      contractNumber: await this.generateContractNumber(),
      status: ContractStatus.DRAFT,
      totalOrdered: 0,
      totalDelivered: 0,
      utilizationPercentage: 0,
      createdBy: by,
      updatedBy: by,
      lifecycleHistory: [event('created', by)],
    });
    const saved = await this.contractRepository.save(contract);
    await this.eventBusService.emit<any>(WorkflowEventType.CONTRACT_CREATED, {
      contractId: saved.id,
      contractNumber: saved.contractNumber,
      userId: by,
    });
    return saved;
  }

  async findAll(filters: VendorContractListQueryDto = {}): Promise<VendorContract[]> {
    // Contracts whose end date has passed read as expired straight away,
    // not only after the nightly sweep.
    await this.expireDueContracts();
    const query = this.contractRepository.createQueryBuilder('contract');
    if (filters.status) {
      query.andWhere('contract.status = :status', { status: filters.status });
    }
    if (filters.vendorId) {
      query.andWhere('contract.vendorId = :vendorId', { vendorId: filters.vendorId });
    }
    if (filters.contractType) {
      query.andWhere('contract.contractType = :contractType', {
        contractType: filters.contractType,
      });
    }
    if (filters.expiringWithinDays) {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() + filters.expiringWithinDays);
      query.andWhere('contract.status = :activeStatus', { activeStatus: ContractStatus.ACTIVE });
      query.andWhere('contract.endDate <= :cutoffDate', { cutoffDate });
    }
    query.orderBy('contract.createdAt', 'DESC');
    return query.getMany();
  }

  async findOne(id: string): Promise<VendorContract> {
    const contract = await this.contractRepository.findOne({ where: { id } });
    if (!contract) {
      throw new NotFoundException(`Contract with ID ${id} not found`);
    }
    return contract;
  }

  /** Edit a draft. Live contracts change through amend / renew / terminate. */
  async update(id: string, dto: UpdateVendorContractDto): Promise<VendorContract> {
    const contract = await this.findOne(id);
    if (contract.status !== ContractStatus.DRAFT) {
      throw new BadRequestException(
        'Only a draft contract can be edited; amend an active one instead',
      );
    }
    const { startDate, endDate, ...rest } = dto;
    this.assertDates(startDate ?? contract.startDate, endDate ?? contract.endDate);
    Object.assign(contract, rest);
    if (startDate) contract.startDate = new Date(startDate);
    if (endDate) contract.endDate = new Date(endDate);
    contract.updatedBy = actor();
    return this.contractRepository.save(contract);
  }

  /** Internal bookkeeping (utilisation, price revisions). */
  private async patch(id: string, changes: Partial<VendorContract>): Promise<VendorContract> {
    const contract = await this.findOne(id);
    Object.assign(contract, changes);
    return this.contractRepository.save(contract);
  }

  async delete(id: string): Promise<void> {
    const contract = await this.findOne(id);
    if (contract.status !== ContractStatus.DRAFT) {
      throw new BadRequestException('Only a draft contract can be deleted; terminate it instead');
    }
    await this.contractRepository.remove(contract);
  }

  async submitForApproval(id: string): Promise<VendorContract> {
    const contract = await this.findOne(id);
    if (contract.status !== ContractStatus.DRAFT) {
      throw new BadRequestException('Only draft contracts can be submitted for approval');
    }
    const by = actor();
    contract.status = ContractStatus.PENDING_APPROVAL;
    contract.updatedBy = by;
    this.record(contract, event('submitted', by));
    const updated = await this.contractRepository.save(contract);
    await this.eventBusService.emit<any>(WorkflowEventType.CONTRACT_SUBMITTED_FOR_APPROVAL, {
      contractId: id,
      contractNumber: contract.contractNumber,
      userId: by,
    });
    return updated;
  }

  async approve(id: string, notes?: string): Promise<VendorContract> {
    const contract = await this.findOne(id);
    if (contract.status !== ContractStatus.PENDING_APPROVAL) {
      throw new BadRequestException('Contract is not pending approval');
    }
    const by = actor();
    if (contract.createdBy && contract.createdBy === by && by !== 'system') {
      throw new ForbiddenException('The person who drafted a contract cannot approve it');
    }
    if (new Date(contract.endDate) < startOfToday()) {
      throw new BadRequestException(
        'The contract end date has already passed; edit the dates first',
      );
    }
    contract.status = ContractStatus.ACTIVE;
    contract.approvedBy = by;
    contract.approvedAt = new Date();
    contract.approvalNotes = notes || '';
    contract.effectiveDate = contract.startDate;
    contract.updatedBy = by;
    this.record(contract, event('approved', by, notes));
    const updated = await this.contractRepository.save(contract);
    await this.eventBusService.emit<any>(WorkflowEventType.CONTRACT_APPROVED, {
      contractId: id,
      approvedBy: by,
      userId: by,
    });
    return updated;
  }

  /** Send a pending contract back to draft with the reviewer's reason. */
  async reject(id: string, reason: string): Promise<VendorContract> {
    const contract = await this.findOne(id);
    if (contract.status !== ContractStatus.PENDING_APPROVAL) {
      throw new BadRequestException('Contract is not pending approval');
    }
    const by = actor();
    contract.status = ContractStatus.DRAFT;
    contract.approvalNotes = reason;
    contract.updatedBy = by;
    this.record(contract, event('rejected', by, reason));
    return this.contractRepository.save(contract);
  }

  async amend(id: string, dto: AmendContractDto): Promise<VendorContract> {
    const contract = await this.findOne(id);
    if (contract.status !== ContractStatus.ACTIVE) {
      throw new BadRequestException('Only an active contract can be amended');
    }
    const details: Record<string, string | number | null> = { type: dto.amendmentType };
    if (dto.newValue !== undefined) {
      details.previousValue = contract.totalValue != null ? Number(contract.totalValue) : null;
      details.newValue = dto.newValue;
      contract.totalValue = dto.newValue;
    }
    if (dto.newEndDate) {
      this.assertDates(contract.startDate, dto.newEndDate);
      details.previousEndDate = day(contract.endDate);
      details.newEndDate = dto.newEndDate;
      contract.endDate = new Date(dto.newEndDate);
    }
    if (dto.paymentTerms !== undefined) {
      details.previousPaymentTerms = contract.paymentTerms ?? null;
      details.newPaymentTerms = dto.paymentTerms;
      contract.paymentTerms = dto.paymentTerms;
    }
    if (dto.effectiveDate) details.effectiveDate = dto.effectiveDate;
    const by = actor();
    contract.updatedBy = by;
    this.record(contract, event('amended', by, dto.description, details));
    return this.contractRepository.save(contract);
  }

  async terminate(id: string, dto: TerminateContractDto): Promise<VendorContract> {
    const contract = await this.findOne(id);
    if (contract.status !== ContractStatus.ACTIVE && contract.status !== ContractStatus.SUSPENDED) {
      throw new BadRequestException('Only an active contract can be terminated');
    }
    const by = actor();
    contract.status = ContractStatus.TERMINATED;
    contract.terminationDate = dto.terminationDate ? new Date(dto.terminationDate) : new Date();
    contract.terminationReason = dto.reason;
    contract.updatedBy = by;
    this.record(
      contract,
      event('terminated', by, dto.reason, {
        type: dto.terminationType ?? null,
        penaltyAmount: dto.penaltyAmount ?? null,
        terminationDate: day(contract.terminationDate),
      }),
    );
    const updated = await this.contractRepository.save(contract);
    await this.eventBusService.emit<any>(WorkflowEventType.CONTRACT_TERMINATED, {
      contractId: id,
      reason: dto.reason,
      userId: by,
    });
    return updated;
  }

  /** Extend an active or expired contract to a later end date. */
  async renew(id: string, dto: RenewContractDto): Promise<VendorContract> {
    const contract = await this.findOne(id);
    if (contract.status !== ContractStatus.ACTIVE && contract.status !== ContractStatus.EXPIRED) {
      throw new BadRequestException('Only an active or expired contract can be renewed');
    }
    const newEnd = new Date(dto.newEndDate);
    if (newEnd <= new Date(contract.endDate)) {
      throw new BadRequestException('The renewed end date must be after the current end date');
    }
    if (newEnd < startOfToday()) {
      throw new BadRequestException('The renewed end date must be in the future');
    }
    const by = actor();
    const details: Record<string, string | number | null> = {
      previousEndDate: day(contract.endDate),
      newEndDate: dto.newEndDate,
      renewalType: dto.renewalType ?? null,
    };
    if (dto.newStartDate) {
      this.assertDates(dto.newStartDate, dto.newEndDate);
      details.previousStartDate = day(contract.startDate);
      contract.startDate = new Date(dto.newStartDate);
    }
    if (dto.newValue !== undefined) {
      details.previousValue = contract.totalValue != null ? Number(contract.totalValue) : null;
      details.newValue = dto.newValue;
      contract.totalValue = dto.newValue;
    }
    contract.endDate = newEnd;
    contract.status = ContractStatus.ACTIVE;
    contract.updatedBy = by;
    this.record(contract, event('renewed', by, dto.notes, details));
    const updated = await this.contractRepository.save(contract);
    await this.eventBusService.emit<any>(WorkflowEventType.CONTRACT_RENEWED, {
      contractId: id,
      newEndDate: dto.newEndDate,
      userId: by,
    });
    return updated;
  }

  /**
   * Mark active contracts whose end date has passed as expired. Runs nightly
   * for every company (no tenant context) and on each list read (scoped to
   * the caller's company by the tenant filter).
   */
  @Cron(CronExpression.EVERY_DAY_AT_1AM)
  @RunOncePerSchedule('procurement.expireDueContracts')
  async expireDueContracts(): Promise<number> {
    const due = await this.contractRepository.find({
      where: { status: ContractStatus.ACTIVE, endDate: LessThan(startOfToday()) },
      take: 500,
    });
    for (const contract of due) {
      contract.status = ContractStatus.EXPIRED;
      contract.updatedBy = 'system';
      this.record(contract, event('expired', 'system', `Ended on ${day(contract.endDate)}`));
    }
    if (due.length) await this.contractRepository.save(due);
    return due.length;
  }

  private record(contract: VendorContract, e: ContractLifecycleEvent): void {
    contract.lifecycleHistory = [...(contract.lifecycleHistory ?? []), e];
  }

  private assertDates(start: string | Date, end: string | Date): void {
    if (new Date(end) <= new Date(start)) {
      throw new BadRequestException('The end date must be after the start date');
    }
  }

  async checkContractAvailability(
    itemId: string,
    vendorId?: string,
  ): Promise<VendorContract | null> {
    const now = new Date();

    const query = this.contractRepository
      .createQueryBuilder('contract')
      .where('contract.status = :status', { status: ContractStatus.ACTIVE })
      .andWhere('contract.startDate <= :now', { now })
      .andWhere('contract.endDate >= :now', { now });

    if (vendorId) {
      query.andWhere('contract.vendorId = :vendorId', { vendorId });
    }

    const contracts = await query.getMany();

    // Filter by item existence in JSON column
    const activeContracts = contracts.filter(
      (c) => c.items && c.items.some((i) => i.itemId === itemId),
    );

    if (activeContracts.length === 0) return null;

    return activeContracts.reduce((best, current) => {
      const currentItem = current.items.find((i) => i.itemId === itemId);
      const bestItem = best.items.find((i) => i.itemId === itemId);
      return (currentItem?.unitPrice || Infinity) < (bestItem?.unitPrice || Infinity)
        ? current
        : best;
    });
  }

  async getContractPrice(contractId: string, itemId: string): Promise<ContractItem | null> {
    const contract = await this.findOne(contractId);
    return contract.items?.find((i) => i.itemId === itemId) || null;
  }

  async addPriceRevision(
    contractId: string,
    itemId: string,
    newPrice: number,
    reason: string,
    revisedBy: string,
  ): Promise<VendorContract> {
    const contract = await this.findOne(contractId);
    const items = [...(contract.items || [])];
    const itemIndex = items.findIndex((i) => i.itemId === itemId);

    if (itemIndex === -1) {
      throw new NotFoundException(`Item ${itemId} not found in contract`);
    }

    const previousPrice = items[itemIndex].unitPrice;
    const percentageChange = ((newPrice - previousPrice) / previousPrice) * 100;

    const revision: PriceRevision = {
      id: uuidv4(),
      revisionDate: new Date().toISOString(),
      previousPrice,
      newPrice,
      percentageChange,
      reason,
    };

    items[itemIndex].unitPrice = newPrice;
    const history = [...(contract.priceRevisionHistory || []), revision];

    await this.eventBusService.emit<any>(WorkflowEventType.CONTRACT_PRICE_REVISED, {
      contractId,
      itemId,
      previousPrice,
      newPrice,
      percentageChange,
      userId: revisedBy,
    });

    return await this.patch(contractId, {
      items,
      priceRevisionHistory: history,
      updatedBy: revisedBy,
    });
  }

  async updateUtilization(
    contractId: string,
    orderedAmount: number,
    deliveredAmount: number,
  ): Promise<VendorContract> {
    const contract = await this.findOne(contractId);

    const newTotalOrdered = Number(contract.totalOrdered) + orderedAmount;
    const newTotalDelivered = Number(contract.totalDelivered) + deliveredAmount;
    const utilizationPercentage = contract.totalValue
      ? (newTotalOrdered / Number(contract.totalValue)) * 100
      : 0;

    return await this.patch(contractId, {
      totalOrdered: newTotalOrdered,
      totalDelivered: newTotalDelivered,
      utilizationPercentage,
    });
  }

  async checkExpiringContracts(days: number = 30): Promise<VendorContract[]> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() + days);

    const expiring = await this.contractRepository.find({
      where: {
        status: ContractStatus.ACTIVE,
        endDate: LessThanOrEqual(cutoffDate),
      },
    });

    // Emit alerts for expiring contracts
    for (const contract of expiring) {
      const daysUntilExpiry = Math.ceil(
        (new Date(contract.endDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24),
      );

      await this.eventBusService.emit<any>(WorkflowEventType.CONTRACT_EXPIRING_SOON, {
        contractId: contract.id,
        contractNumber: contract.contractNumber,
        vendorName: contract.vendorName,
        daysUntilExpiry,
        userId: 'SYSTEM',
      });
    }

    return expiring;
  }

  async getContractStatistics(): Promise<{
    total: number;
    byStatus: Record<string, number>;
    byType: Record<string, number>;
    totalValue: number;
    averageUtilization: number;
    expiringSoon: number;
  }> {
    const contracts = await this.contractRepository.find();

    const byStatus: Record<string, number> = {};
    const byType: Record<string, number> = {};
    let totalValue = 0;
    let totalUtilization = 0;

    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() + 30);

    contracts.forEach((c) => {
      byStatus[c.status] = (byStatus[c.status] || 0) + 1;
      byType[c.contractType] = (byType[c.contractType] || 0) + 1;
      totalValue += Number(c.totalValue || 0);
      totalUtilization += Number(c.utilizationPercentage);
    });

    const expiringSoon = contracts.filter(
      (c) => c.status === ContractStatus.ACTIVE && new Date(c.endDate) <= cutoffDate,
    ).length;

    return {
      total: contracts.length,
      byStatus,
      byType,
      totalValue,
      averageUtilization: contracts.length > 0 ? totalUtilization / contracts.length : 0,
      expiringSoon,
    };
  }

  private async generateContractNumber(): Promise<string> {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    return nextDocumentNumber(this.contractRepository, 'contractNumber', {
      format: (next) => {
        const sequence = String(next).padStart(5, '0');
        return `CTR-${year}${month}-${sequence}`;
      },
    });
  }
}
