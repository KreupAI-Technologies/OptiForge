import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { nextDocumentNumber } from '../../../common/numbering/document-sequence';
import { CrmCustomer } from '../../crm/entities/crm-customer.entity';
import {
  actor,
  daysBetween,
  money,
  periodEnd,
  pushEvent,
  startOfDay,
} from '../common/after-sales-util';
import {
  ContractPaymentDto,
  ContractTermsDto,
  CreateContractDto,
  RenewContractDto,
} from '../dto/service-contract.dto';
import { ContractStatus, ServiceContractRecord } from '../entities/service-contract-record.entity';

export type ContractState =
  | 'draft'
  | 'active'
  | 'expiring'
  | 'expired'
  | 'suspended'
  | 'terminated'
  | 'renewed';

/** What a contract covers: labour, parts, or both (preventive covers planned visits only). */
export const contractCovers = (coverage: string) => ({
  labor: ['comprehensive', 'labor_only', 'preventive_only'].includes(coverage),
  parts: ['comprehensive', 'parts_only'].includes(coverage),
});

/**
 * Service contracts (AMC / CMC) in service_contracts: draft -> active <->
 * suspended -> terminated, renewal into the next period, visit allowance,
 * coverage check for a customer on a date, billed / paid / balance.
 */
@Injectable()
export class ServiceContractsService {
  constructor(
    @InjectRepository(ServiceContractRecord)
    private readonly repo: Repository<ServiceContractRecord>,
    @InjectRepository(CrmCustomer) private readonly customers: Repository<CrmCustomer>,
  ) {}

  async create(dto: CreateContractDto) {
    const start = new Date(dto.startDate);
    const c = this.repo.create({
      startDate: start,
      endDate: periodEnd(start, dto.durationMonths),
      durationMonths: dto.durationMonths,
      status: 'draft',
      visitsUsed: 0,
      amountBilled: '0.00',
      amountPaid: '0.00',
      createdBy: actor(),
      timeline: [],
    });
    this.applyTerms(c, dto);
    if (dto.customerId) {
      const cu = await this.customers.findOne({ where: { id: dto.customerId } });
      if (!cu) throw new BadRequestException('Customer not found');
      c.customerId = cu.id;
      c.customerName = cu.customerName;
      c.customerContact = c.customerContact ?? cu.contactPerson ?? null;
      c.customerPhone = c.customerPhone ?? cu.phone ?? null;
      c.customerEmail = c.customerEmail ?? cu.email ?? null;
      c.billingAddress = c.billingAddress ?? cu.location ?? null;
    } else {
      if (!dto.customerName?.trim())
        throw new BadRequestException('Pick the customer or enter their name');
      c.customerName = dto.customerName.trim();
    }
    const number = await nextDocumentNumber(this.repo, 'contractNumber', {
      prefix: `${dto.contractType === 'cmc' ? 'CMC' : 'AMC'}-${start.getFullYear()}-`,
      width: 4,
    });
    c.contractNumber = number;
    c.contractCode = number;
    pushEvent(c, 'created', `${dto.durationMonths} months, ${money(Number(c.totalAmount))}`);
    return this.view(await this.repo.save(c));
  }

  /** state: draft, active, expiring, expired, suspended, terminated, renewed (comma separated). */
  async findAll(f: { state?: string; customerId?: string; search?: string } = {}) {
    const qb = this.repo
      .createQueryBuilder('c')
      .where('c.isActive = true')
      .orderBy('c.endDate', 'ASC');
    if (f.customerId) qb.andWhere('c.customerId = :cu', { cu: f.customerId });
    if (f.search)
      qb.andWhere('(c.contractNumber ILIKE :q OR c.customerName ILIKE :q)', { q: `%${f.search}%` });
    let rows = (await qb.getMany()).map((c) => this.view(c));
    if (f.state) {
      const want = f.state.split(',');
      rows = rows.filter((c) => want.includes(c.state));
    }
    return rows;
  }

  async findOne(id: string) {
    return this.view(await this.load(id));
  }

  async update(id: string, dto: ContractTermsDto) {
    const c = await this.load(id);
    if (!['draft', 'active', 'suspended'].includes(c.status))
      throw new BadRequestException(`A ${c.status} contract cannot be changed`);
    if (c.status !== 'draft' && (dto.contractValue !== undefined || dto.taxPercent !== undefined)) {
      throw new BadRequestException(
        'The price of an active contract is fixed; renew it to change the price',
      );
    }
    this.applyTerms(c, dto);
    pushEvent(c, 'updated', Object.keys(dto).join(', '));
    return this.view(await this.repo.save(c));
  }

  async activate(id: string) {
    const c = await this.load(id);
    if (c.status !== 'draft')
      throw new BadRequestException(`Only a draft can be activated (this one is ${c.status})`);
    if (new Date(c.endDate) < new Date())
      throw new BadRequestException('The contract period is already over');
    if (Number(c.totalAmount) <= 0 && c.contractType !== 'pay_per_visit') {
      throw new BadRequestException('Set the contract value before activating');
    }
    c.status = 'active';
    c.approvedBy = actor();
    c.approvedAt = new Date();
    pushEvent(c, 'activated');
    const saved = await this.repo.save(c);
    if (c.renewedFromId) {
      const prev = await this.repo.findOne({ where: { id: c.renewedFromId } });
      if (prev && ['active', 'suspended'].includes(prev.status)) {
        prev.status = 'renewed';
        pushEvent(prev, 'renewed', `Continued by ${c.contractNumber}`);
        await this.repo.save(prev);
      }
    }
    return this.view(saved);
  }

  async suspend(id: string, reason: string) {
    const c = await this.load(id);
    if (c.status !== 'active')
      throw new BadRequestException('Only an active contract can be suspended');
    c.status = 'suspended';
    c.statusReason = reason.trim();
    pushEvent(c, 'suspended', c.statusReason);
    return this.view(await this.repo.save(c));
  }

  async resume(id: string) {
    const c = await this.load(id);
    if (c.status !== 'suspended')
      throw new BadRequestException('Only a suspended contract can be resumed');
    c.status = 'active';
    c.statusReason = null;
    pushEvent(c, 'resumed');
    return this.view(await this.repo.save(c));
  }

  async terminate(id: string, reason: string) {
    const c = await this.load(id);
    if (!['active', 'suspended'].includes(c.status))
      throw new BadRequestException(`A ${c.status} contract cannot be terminated`);
    c.status = 'terminated';
    c.statusReason = reason.trim();
    pushEvent(c, 'terminated', c.statusReason);
    return this.view(await this.repo.save(c));
  }

  /** The next period as a draft (same terms, optional price change), starting the day after this one ends. */
  async renew(id: string, dto: RenewContractDto) {
    const c = await this.load(id);
    if (!['active', 'suspended'].includes(c.status))
      throw new BadRequestException(`A ${c.status} contract cannot be renewed`);
    if (c.renewedToId) {
      const next = await this.repo.findOne({ where: { id: c.renewedToId } });
      if (next && next.isActive && next.status === 'draft') {
        throw new BadRequestException(`Renewal ${next.contractNumber} is already drafted`);
      }
    }
    const factor = 1 + (dto.priceChangePercent ?? 0) / 100;
    const value = Number(c.contractValue) * factor;
    const taxRate =
      Number(c.contractValue) > 0 ? Number(c.taxAmount ?? 0) / Number(c.contractValue) : 0;
    const start = startOfDay(new Date(new Date(c.endDate).getTime() + 86_400_000));
    const months = dto.durationMonths ?? c.durationMonths;
    const next = this.repo.create({
      ...c,
      id: undefined as unknown as string,
      startDate: start,
      endDate: periodEnd(start, months),
      durationMonths: months,
      visitsIncluded: dto.visitsIncluded ?? c.visitsIncluded,
      visitsUsed: 0,
      contractValue: money(value),
      taxAmount: money(value * taxRate),
      totalAmount: money(value * (1 + taxRate)),
      amountBilled: '0.00',
      amountPaid: '0.00',
      balanceDue: money(value * (1 + taxRate)),
      status: 'draft' as ContractStatus,
      approvedBy: null,
      approvedAt: null,
      statusReason: null,
      renewedFromId: c.id,
      renewedToId: null,
      createdBy: actor(),
      timeline: [],
      createdAt: undefined as unknown as Date,
      updatedAt: undefined as unknown as Date,
    });
    const number = await nextDocumentNumber(this.repo, 'contractNumber', {
      prefix: `${c.contractType === 'cmc' ? 'CMC' : 'AMC'}-${start.getFullYear()}-`,
      width: 4,
    });
    next.contractNumber = number;
    next.contractCode = number;
    pushEvent(
      next,
      'created',
      `Renewal of ${c.contractNumber}${dto.priceChangePercent ? `, price ${dto.priceChangePercent > 0 ? '+' : ''}${dto.priceChangePercent}%` : ''}`,
    );
    const saved = await this.repo.save(next);
    c.renewedToId = saved.id;
    c.renewalDate = new Date();
    pushEvent(c, 'renewal_drafted', saved.contractNumber);
    await this.repo.save(c);
    return this.view(saved);
  }

  async recordPayment(id: string, dto: ContractPaymentDto) {
    const c = await this.load(id);
    if (c.status === 'draft') throw new BadRequestException('Activate the contract first');
    const balance = Number(c.totalAmount) - Number(c.amountPaid ?? 0);
    if (dto.amount > balance + 0.001)
      throw new BadRequestException(`Only ${money(balance)} is due`);
    c.amountPaid = money(Number(c.amountPaid ?? 0) + dto.amount);
    c.balanceDue = money(Number(c.totalAmount) - Number(c.amountPaid));
    pushEvent(c, 'payment', `${money(dto.amount)}${dto.reference ? ` (${dto.reference})` : ''}`);
    return this.view(await this.repo.save(c));
  }

  /** A covered visit happened (field job completed under the contract). */
  async useVisit(id: string, ref: string) {
    const c = await this.repo.findOne({ where: { id } });
    if (!c) return null;
    c.visitsUsed += 1;
    pushEvent(c, 'visit', ref);
    return this.repo.save(c);
  }

  /** Is the customer covered on that date, and for what? */
  async coverage(customerId: string, date?: string) {
    const at = date ? new Date(date) : new Date();
    // A contract renewed early keeps covering its own period; its renewal takes over from its start date.
    const rows = await this.repo.find({
      where: { customerId, isActive: true, status: In(['active', 'renewed']) },
    });
    const live = rows
      .filter((c) => new Date(c.startDate) <= at && new Date(c.endDate) >= at)
      .map((c) => this.view(c));
    const usable = live.find((c) => c.visitsLeft == null || c.visitsLeft > 0);
    return {
      covered: !!usable,
      contract: usable ?? live[0] ?? null,
      covers: usable ? contractCovers(usable.coverageType) : { labor: false, parts: false },
      reason: usable ? null : live.length ? 'All contract visits used' : 'No active contract',
    };
  }

  async remove(id: string) {
    const c = await this.load(id);
    if (c.status !== 'draft')
      throw new BadRequestException('Only a draft can be deleted; terminate an active contract');
    c.isActive = false;
    await this.repo.save(c);
    if (c.renewedFromId) {
      const prev = await this.repo.findOne({ where: { id: c.renewedFromId } });
      if (prev && prev.renewedToId === c.id) {
        prev.renewedToId = null;
        await this.repo.save(prev);
      }
    }
    return { deleted: true };
  }

  async statistics() {
    const all = (await this.repo.find({ where: { isActive: true } })).map((c) => this.view(c));
    const by: Record<string, number> = {};
    for (const c of all) by[c.state] = (by[c.state] ?? 0) + 1;
    const live = all.filter((c) => ['active', 'expiring'].includes(c.state));
    return {
      total: all.length,
      byState: by,
      active: live.length,
      expiring: by.expiring ?? 0,
      liveValue: money(live.reduce((s, c) => s + Number(c.totalAmount), 0)),
      outstanding: money(
        all.filter((c) => c.status !== 'draft').reduce((s, c) => s + c.outstanding, 0),
      ),
      visitsUsed: live.reduce((s, c) => s + c.visitsUsed, 0),
      renewalsDue: all.filter((c) => c.renewalDue).length,
    };
  }

  // ─── internals ─────────────────────────────────────────────────────────────

  private applyTerms(c: ServiceContractRecord, dto: ContractTermsDto) {
    const simple: Array<keyof ContractTermsDto> = [
      'contractType',
      'coverageType',
      'visitsIncluded',
      'responseTimeHours',
      'resolutionTimeHours',
      'billingFrequency',
      'paymentTerms',
      'inclusions',
      'exclusions',
      'termsAndConditions',
      'specialConditions',
      'autoRenewal',
      'renewalReminder',
      'customerContact',
      'customerEmail',
      'customerPhone',
      'billingAddress',
      'remarks',
    ];
    for (const k of simple) if (dto[k] !== undefined) (c as any)[k] = dto[k];
    if (dto.contractValue !== undefined || dto.taxPercent !== undefined) {
      const value = dto.contractValue ?? Number(c.contractValue ?? 0);
      const rate =
        dto.taxPercent ??
        (Number(c.contractValue ?? 0) > 0
          ? (Number(c.taxAmount ?? 0) / Number(c.contractValue)) * 100
          : 18);
      c.contractValue = money(value);
      c.taxAmount = money((value * rate) / 100);
      c.totalAmount = money(value + (value * rate) / 100);
      c.balanceDue = money(Number(c.totalAmount) - Number(c.amountPaid ?? 0));
    }
  }

  private async load(id: string) {
    const c = await this.repo.findOne({ where: { id, isActive: true } });
    if (!c) throw new NotFoundException(`Service contract ${id} not found`);
    return c;
  }

  view(c: ServiceContractRecord) {
    const now = new Date();
    const end = new Date(c.endDate);
    const daysLeft = daysBetween(now, end);
    let state: ContractState = c.status;
    if (c.status === 'active')
      state = end < now ? 'expired' : daysLeft <= (c.renewalReminder ?? 30) ? 'expiring' : 'active';
    const outstanding = Math.max(0, Number(c.totalAmount) - Number(c.amountPaid ?? 0));
    return {
      ...c,
      state,
      daysLeft: ['terminated', 'renewed'].includes(c.status) ? null : daysLeft,
      visitsLeft: c.visitsIncluded != null ? Math.max(0, c.visitsIncluded - c.visitsUsed) : null,
      outstanding: Number(money(outstanding)),
      unbilled: Number(money(Math.max(0, Number(c.totalAmount) - Number(c.amountBilled ?? 0)))),
      renewalDue: (state === 'expiring' || state === 'expired') && !c.renewedToId,
      covers: contractCovers(c.coverageType),
    };
  }
}
