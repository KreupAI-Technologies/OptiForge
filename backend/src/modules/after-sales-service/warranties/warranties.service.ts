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
  ApproveClaimDto,
  CloseClaimDto,
  CreateClaimDto,
  CreateWarrantyDto,
  ExtendWarrantyDto,
  ReviewClaimDto,
  TransferWarrantyDto,
  UpdateWarrantyDto,
} from '../dto/warranty.dto';
import { ServiceRequestRecord } from '../entities/service-request-record.entity';
import { ClaimStatus, WarrantyClaimRecord } from '../entities/warranty-claim-record.entity';
import { WarrantyRecord } from '../entities/warranty-record.entity';

export type WarrantyState = 'active' | 'expiring' | 'expired' | 'void';
const EXPIRING_DAYS = 30;

/** Last covered moment: the extended end when there is one. */
export const coverEnd = (w: Pick<WarrantyRecord, 'warrantyEndDate' | 'extendedWarrantyEnd'>) =>
  new Date(w.extendedWarrantyEnd ?? w.warrantyEndDate);

export function warrantyState(w: WarrantyRecord, now = new Date()): WarrantyState {
  if (w.status === 'void') return 'void';
  const end = coverEnd(w);
  if (end < now) return 'expired';
  return daysBetween(now, end) <= EXPIRING_DAYS ? 'expiring' : 'active';
}

/** What the coverage pays of a claim. */
export function coveredValue(coverage: string, parts: number, labor: number, other: number) {
  switch (coverage) {
    case 'parts_only':
      return parts;
    case 'labor_only':
      return labor;
    case 'limited':
      return parts + labor;
    default:
      return parts + labor + other;
  }
}

/**
 * Warranties (warranty_registrations) and their claims (warranty_claims).
 * Claims are checked against the warranty period, its claim count and value
 * caps and its coverage; approving a claim uses up the warranty's allowance.
 */
@Injectable()
export class WarrantiesService {
  constructor(
    @InjectRepository(WarrantyRecord) private readonly repo: Repository<WarrantyRecord>,
    @InjectRepository(WarrantyClaimRecord) private readonly claims: Repository<WarrantyClaimRecord>,
    @InjectRepository(CrmCustomer) private readonly customers: Repository<CrmCustomer>,
    @InjectRepository(ServiceRequestRecord)
    private readonly requests: Repository<ServiceRequestRecord>,
  ) {}

  // ─── Warranties ────────────────────────────────────────────────────────────

  async create(dto: CreateWarrantyDto) {
    const serial = dto.serialNumber.trim();
    const purchase = new Date(dto.purchaseDate);
    const start = dto.warrantyStartDate ? new Date(dto.warrantyStartDate) : purchase;
    if (start < startOfDay(purchase))
      throw new BadRequestException('The warranty cannot start before the purchase date');
    const end = periodEnd(start, dto.durationMonths);
    const live = (
      await this.repo.find({ where: { serialNumber: serial, isActive: true, status: 'active' } })
    ).find((w) => coverEnd(w) >= start);
    if (live)
      throw new BadRequestException(
        `Serial ${serial} is already covered by ${live.warrantyNumber}`,
      );

    const w = this.repo.create({
      productName: dto.productName.trim(),
      productCode: dto.productCode ?? null,
      serialNumber: serial,
      purchaseDate: purchase,
      purchaseInvoice: dto.purchaseInvoice ?? null,
      dealerName: dto.dealerName ?? null,
      warrantyTypeName: dto.warrantyTypeName ?? 'standard',
      warrantyStartDate: start,
      warrantyEndDate: end,
      durationMonths: dto.durationMonths,
      coverageType: dto.coverageType as WarrantyRecord['coverageType'],
      maxClaimsAllowed: dto.maxClaimsAllowed ?? null,
      maxClaimAmount: dto.maxClaimAmount != null ? money(dto.maxClaimAmount) : null,
      amountClaimed: '0.00',
      claimsUsed: 0,
      exclusions: dto.exclusions ?? [],
      remarks: dto.remarks ?? null,
      status: 'active',
      registeredBy: actor(),
      registrationDate: new Date(),
      timeline: [],
      customerContact: dto.customerContact ?? null,
      customerPhone: dto.customerPhone ?? null,
      customerEmail: dto.customerEmail ?? null,
    });
    await this.setCustomer(w, dto.customerId, dto.customerName);
    const number = await nextDocumentNumber(this.repo, 'warrantyNumber', {
      prefix: `WRN-${new Date().getFullYear()}-`,
      width: 5,
    });
    w.warrantyNumber = number;
    w.warrantyCode = number;
    pushEvent(
      w,
      'registered',
      `${dto.durationMonths} months, ${dto.coverageType.replace('_', ' ')}`,
    );
    return this.view(await this.repo.save(w));
  }

  /** state: active, expiring, expired, void (comma separated). */
  async findAll(f: { state?: string; customerId?: string; search?: string } = {}) {
    const qb = this.repo
      .createQueryBuilder('w')
      .where('w.isActive = true')
      .orderBy('w.warrantyEndDate', 'ASC');
    if (f.customerId) qb.andWhere('w.customerId = :c', { c: f.customerId });
    if (f.search) {
      qb.andWhere(
        '(w.warrantyNumber ILIKE :q OR w.customerName ILIKE :q OR w.serialNumber ILIKE :q OR w.productName ILIKE :q)',
        { q: `%${f.search}%` },
      );
    }
    let rows = (await qb.getMany()).map((w) => this.view(w));
    if (f.state) {
      const want = f.state.split(',');
      rows = rows.filter((w) => want.includes(w.state));
    }
    return rows;
  }

  async findOne(id: string) {
    const w = await this.load(id);
    const claims = await this.claims.find({
      where: { warrantyId: w.id, isActive: true },
      order: { claimDate: 'DESC' },
    });
    return { ...this.view(w), claims: claims.map((c) => this.claimView(c)) };
  }

  async update(id: string, dto: UpdateWarrantyDto) {
    const w = await this.load(id);
    if (w.status === 'void') throw new BadRequestException('A void warranty cannot be changed');
    const changed: string[] = [];
    for (const [k, v] of Object.entries(dto)) {
      if (v === undefined) continue;
      const val = k === 'maxClaimAmount' ? money(v as number) : v;
      if ((w as any)[k] !== val) {
        (w as any)[k] = val;
        changed.push(k);
      }
    }
    if (changed.length) pushEvent(w, 'updated', changed.join(', '));
    return this.view(await this.repo.save(w));
  }

  async extend(id: string, dto: ExtendWarrantyDto) {
    const w = await this.load(id);
    if (w.status === 'void') throw new BadRequestException('A void warranty cannot be extended');
    const end = coverEnd(w);
    if (daysBetween(end, new Date()) > 90) {
      throw new BadRequestException(
        'The warranty ended more than 90 days ago; register a new one instead',
      );
    }
    const from = end < new Date() ? new Date() : new Date(end.getTime() + 1000);
    w.extendedWarrantyEnd = periodEnd(from, dto.months);
    w.extensionCost = money(Number(w.extensionCost ?? 0) + (dto.cost ?? 0));
    w.warrantyTypeName = 'extended';
    pushEvent(
      w,
      'extended',
      `+${dto.months} months to ${w.extendedWarrantyEnd.toISOString().slice(0, 10)}${dto.cost ? `, cost ${money(dto.cost)}` : ''}${dto.note ? `: ${dto.note}` : ''}`,
    );
    return this.view(await this.repo.save(w));
  }

  async transfer(id: string, dto: TransferWarrantyDto) {
    const w = await this.load(id);
    if (warrantyState(w) === 'void' || warrantyState(w) === 'expired') {
      throw new BadRequestException('Only a live warranty can be transferred');
    }
    const open = await this.claims.count({
      where: { warrantyId: w.id, status: In(['submitted', 'under_review']) },
    });
    if (open) throw new BadRequestException('Settle the open claims before transferring');
    const previous = w.customerName;
    await this.setCustomer(w, dto.customerId, dto.customerName);
    if (w.customerName === previous) throw new BadRequestException('Pick the new owner');
    w.isTransferred = true;
    w.transferredFrom = previous;
    w.transferredTo = w.customerName;
    w.transferDate = new Date();
    w.customerContact = null;
    w.customerPhone = null;
    w.customerEmail = null;
    pushEvent(w, 'transferred', `${previous} -> ${w.customerName}: ${dto.reason}`);
    return this.view(await this.repo.save(w));
  }

  async void(id: string, reason: string) {
    const w = await this.load(id);
    if (w.status === 'void') throw new BadRequestException('Already void');
    const open = await this.claims.count({
      where: { warrantyId: w.id, status: In(['submitted', 'under_review']) },
    });
    if (open) throw new BadRequestException('Reject or settle the open claims first');
    w.status = 'void';
    w.voidReason = reason.trim();
    pushEvent(w, 'voided', w.voidReason);
    return this.view(await this.repo.save(w));
  }

  async remove(id: string) {
    const w = await this.load(id);
    const any = await this.claims.count({ where: { warrantyId: w.id } });
    if (any)
      throw new BadRequestException('A warranty with claims cannot be deleted; void it instead');
    w.isActive = false;
    await this.repo.save(w);
    return { deleted: true };
  }

  /**
   * Is this serial (or customer's product) covered on that date? Used when a
   * service request comes in.
   */
  async coverage(serialNumber: string, date?: string) {
    const at = date ? new Date(date) : new Date();
    const rows = await this.repo.find({
      where: { serialNumber: serialNumber.trim(), isActive: true },
    });
    const covering = rows.find(
      (w) => w.status !== 'void' && new Date(w.warrantyStartDate) <= at && coverEnd(w) >= at,
    );
    if (!covering)
      return {
        covered: false,
        warranty: null,
        reason: rows.length ? 'Warranty expired or void' : 'No warranty registered',
      };
    const v = this.view(covering);
    const reason =
      v.claimsLeft === 0
        ? 'Claim limit reached'
        : v.amountLeft === 0
          ? 'Claim value limit reached'
          : null;
    return { covered: !reason, warranty: v, reason };
  }

  async statistics() {
    const all = (await this.repo.find({ where: { isActive: true } })).map((w) => this.view(w));
    const claims = await this.claims.find({ where: { isActive: true } });
    const by = (s: string) => all.filter((w) => w.state === s).length;
    const claimBy: Record<string, number> = {};
    for (const c of claims) claimBy[c.status] = (claimBy[c.status] ?? 0) + 1;
    const decided = claims.filter((c) => ['approved', 'closed', 'rejected'].includes(c.status));
    return {
      total: all.length,
      active: by('active') + by('expiring'),
      expiring: by('expiring'),
      expired: by('expired'),
      void: by('void'),
      claims: claims.length,
      claimsByStatus: claimBy,
      pendingClaims: (claimBy.submitted ?? 0) + (claimBy.under_review ?? 0),
      approvalRate: decided.length
        ? Math.round(
            (decided.filter((c) => c.status !== 'rejected').length / decided.length) * 1000,
          ) / 10
        : null,
      approvedValue: money(claims.reduce((s, c) => s + Number(c.approvedAmount ?? 0), 0)),
    };
  }

  // ─── Claims ────────────────────────────────────────────────────────────────

  async createClaim(warrantyId: string, dto: CreateClaimDto) {
    const w = await this.load(warrantyId);
    const failure = dto.failureDate ? new Date(dto.failureDate) : new Date();
    if (failure > new Date())
      throw new BadRequestException('The failure date cannot be in the future');
    if (w.status === 'void')
      throw new BadRequestException(
        `${w.warrantyNumber} is void${w.voidReason ? `: ${w.voidReason}` : ''}`,
      );
    if (startOfDay(failure) < startOfDay(new Date(w.warrantyStartDate))) {
      throw new BadRequestException(`The failure is before ${w.warrantyNumber} started`);
    }
    if (failure > coverEnd(w)) {
      throw new BadRequestException(
        `${w.warrantyNumber} ended on ${coverEnd(w).toISOString().slice(0, 10)}; the failure is outside the warranty period`,
      );
    }
    const pending = await this.claims.count({
      where: { warrantyId: w.id, status: In(['submitted', 'under_review']) },
    });
    if (w.maxClaimsAllowed != null && w.claimsUsed + pending >= w.maxClaimsAllowed) {
      throw new BadRequestException(
        `${w.warrantyNumber} allows ${w.maxClaimsAllowed} claim(s); none left`,
      );
    }
    if (dto.serviceRequestId) {
      const sr = await this.requests.findOne({ where: { id: dto.serviceRequestId } });
      if (!sr) throw new BadRequestException('Service request not found');
    }
    const parts = (dto.partsReplaced ?? []).reduce((s, p) => s + p.quantity * p.unitPrice, 0);
    const labor = dto.laborCost ?? 0;
    const other = dto.otherCosts ?? 0;
    const covered = coveredValue(w.coverageType, parts, labor, other);
    const number = await nextDocumentNumber(this.claims, 'claimNumber', {
      prefix: `WCL-${new Date().getFullYear()}-`,
      width: 5,
    });
    const c = this.claims.create({
      claimNumber: number,
      claimCode: number,
      claimDate: new Date(),
      warrantyId: w.id,
      warrantyNumber: w.warrantyNumber,
      serialNumber: w.serialNumber,
      productName: w.productName,
      customerId: w.customerId,
      customerName: w.customerName,
      customerContact: w.customerContact,
      serviceRequestId: dto.serviceRequestId ?? null,
      failureDate: failure,
      issueDescription: dto.issueDescription.trim(),
      defectType: dto.defectType ?? null,
      failureMode: dto.failureMode ?? null,
      partsReplaced: dto.partsReplaced ?? [],
      partsCost: money(parts),
      laborCost: money(labor),
      otherCosts: money(other),
      totalClaimValue: money(parts + labor + other),
      coveredAmount: money(covered),
      submittedAt: new Date(),
      status: 'submitted',
      createdBy: actor(),
      timeline: [],
    });
    pushEvent(
      c,
      'submitted',
      `Claimed ${money(parts + labor + other)}, covered ${money(covered)} (${w.coverageType.replace('_', ' ')})`,
    );
    const saved = await this.claims.save(c);
    pushEvent(w, 'claim_submitted', saved.claimNumber);
    await this.repo.save(w);
    return this.claimView(saved);
  }

  async findAllClaims(
    f: { status?: string; warrantyId?: string; customerId?: string; search?: string } = {},
  ) {
    const qb = this.claims
      .createQueryBuilder('c')
      .where('c.isActive = true')
      .orderBy('c.claimDate', 'DESC');
    if (f.status) qb.andWhere('c.status IN (:...st)', { st: f.status.split(',') });
    if (f.warrantyId) qb.andWhere('c.warrantyId = :w', { w: f.warrantyId });
    if (f.customerId) qb.andWhere('c.customerId = :cu', { cu: f.customerId });
    if (f.search) {
      qb.andWhere(
        '(c.claimNumber ILIKE :q OR c.customerName ILIKE :q OR c.serialNumber ILIKE :q OR c.warrantyNumber ILIKE :q)',
        {
          q: `%${f.search}%`,
        },
      );
    }
    return (await qb.getMany()).map((c) => this.claimView(c));
  }

  async findClaim(id: string) {
    const c = await this.loadClaim(id);
    const w = await this.repo.findOne({ where: { id: c.warrantyId } });
    return { ...this.claimView(c), warranty: w ? this.view(w) : null };
  }

  async reviewClaim(id: string, dto: ReviewClaimDto) {
    const c = await this.loadClaim(id);
    this.expect(c, ['submitted', 'under_review'], 'review');
    c.investigationNotes = dto.investigationNotes?.trim() || c.investigationNotes;
    c.rootCause = dto.rootCause?.trim() || c.rootCause;
    if (dto.isManufacturerDefect !== undefined) c.isManufacturerDefect = dto.isManufacturerDefect;
    c.investigatedAt = new Date();
    const first = c.status === 'submitted';
    c.status = 'under_review';
    pushEvent(
      c,
      first ? 'under_review' : 'investigation_updated',
      dto.investigationNotes ?? dto.rootCause ?? null,
    );
    return this.claimView(await this.claims.save(c));
  }

  /**
   * Approves up to what the coverage pays and the warranty's value cap allows.
   * The warranty, then the claim, are locked for the check and both updates,
   * so concurrent approvals cannot overspend the allowance or lose a count.
   */
  async approveClaim(id: string, dto: ApproveClaimDto) {
    const { warrantyId } = await this.loadClaim(id);
    return this.repo.manager.transaction(async (m) => {
      const warranties = m.getRepository(WarrantyRecord);
      const claims = m.getRepository(WarrantyClaimRecord);
      const w = await warranties.findOne({
        where: { id: warrantyId, isActive: true },
        lock: { mode: 'pessimistic_write' },
      });
      if (!w) throw new NotFoundException(`Warranty ${warrantyId} not found`);
      const c = await claims.findOne({
        where: { id, isActive: true },
        lock: { mode: 'pessimistic_write' },
      });
      if (!c) throw new NotFoundException(`Warranty claim ${id} not found`);
      this.expect(c, ['submitted', 'under_review'], 'approve');
      if (w.status === 'void') throw new BadRequestException(`${w.warrantyNumber} is void`);
      const capLeft =
        w.maxClaimAmount != null
          ? Math.max(0, Number(w.maxClaimAmount) - Number(w.amountClaimed ?? 0))
          : Infinity;
      const limit = Math.min(Number(c.coveredAmount ?? 0), capLeft);
      const amount = dto.approvedAmount ?? limit;
      if (amount > limit + 0.001) {
        throw new BadRequestException(
          `At most ${money(limit)} can be approved (covered ${c.coveredAmount}${capLeft !== Infinity ? `, ${money(capLeft)} left under the cap` : ''})`,
        );
      }
      if (w.maxClaimsAllowed != null && w.claimsUsed >= w.maxClaimsAllowed) {
        throw new BadRequestException(
          `${w.warrantyNumber} has used all ${w.maxClaimsAllowed} claim(s)`,
        );
      }
      c.approvedAmount = money(amount);
      c.approvedBy = actor();
      c.approvedAt = new Date();
      c.approvalNotes = dto.notes?.trim() || null;
      c.status = 'approved';
      pushEvent(
        c,
        'approved',
        `${c.approvedAmount}${c.approvalNotes ? `: ${c.approvalNotes}` : ''}`,
      );
      const saved = await claims.save(c);
      w.claimsUsed += 1;
      w.amountClaimed = money(Number(w.amountClaimed ?? 0) + amount);
      pushEvent(w, 'claim_approved', `${c.claimNumber}: ${c.approvedAmount}`);
      await warranties.save(w);
      return this.claimView(saved);
    });
  }

  async rejectClaim(id: string, reason: string) {
    return this.repo.manager.transaction(async (m) => {
      const claims = m.getRepository(WarrantyClaimRecord);
      const c = await claims.findOne({
        where: { id, isActive: true },
        lock: { mode: 'pessimistic_write' },
      });
      if (!c) throw new NotFoundException(`Warranty claim ${id} not found`);
      this.expect(c, ['submitted', 'under_review'], 'reject');
      c.status = 'rejected';
      c.rejectionReason = reason.trim();
      c.resolvedAt = new Date();
      pushEvent(c, 'rejected', c.rejectionReason);
      return this.claimView(await claims.save(c));
    });
  }

  async closeClaim(id: string, dto: CloseClaimDto) {
    const c = await this.loadClaim(id);
    this.expect(c, ['approved'], 'close');
    c.resolutionType = dto.resolutionType;
    c.resolution = dto.resolution.trim();
    c.vendorClaimNumber = dto.vendorClaimNumber ?? c.vendorClaimNumber;
    c.vendorClaimAmount =
      dto.vendorClaimAmount != null ? money(dto.vendorClaimAmount) : c.vendorClaimAmount;
    c.resolvedAt = c.resolvedAt ?? new Date();
    c.closedAt = new Date();
    c.status = 'closed';
    pushEvent(c, 'closed', `${dto.resolutionType}: ${c.resolution}`);
    return this.claimView(await this.claims.save(c));
  }

  // ─── internals ─────────────────────────────────────────────────────────────

  private async setCustomer(w: WarrantyRecord, customerId?: string, customerName?: string) {
    if (customerId) {
      const c = await this.customers.findOne({ where: { id: customerId } });
      if (!c) throw new BadRequestException('Customer not found');
      w.customerId = c.id;
      w.customerName = c.customerName;
      w.customerContact = w.customerContact ?? c.contactPerson ?? null;
      w.customerPhone = w.customerPhone ?? c.phone ?? null;
      w.customerEmail = w.customerEmail ?? c.email ?? null;
      return;
    }
    if (!customerName?.trim())
      throw new BadRequestException('Pick the customer or enter their name');
    w.customerId = null;
    w.customerName = customerName.trim();
  }

  private async load(id: string) {
    const w = await this.repo.findOne({ where: { id, isActive: true } });
    if (!w) throw new NotFoundException(`Warranty ${id} not found`);
    return w;
  }

  private async loadClaim(id: string) {
    const c = await this.claims.findOne({ where: { id, isActive: true } });
    if (!c) throw new NotFoundException(`Warranty claim ${id} not found`);
    return c;
  }

  private expect(c: WarrantyClaimRecord, allowed: ClaimStatus[], verb: string) {
    if (!allowed.includes(c.status))
      throw new BadRequestException(`Cannot ${verb} a claim that is ${c.status.replace('_', ' ')}`);
  }

  view(w: WarrantyRecord) {
    const now = new Date();
    const end = coverEnd(w);
    const state = warrantyState(w, now);
    const capLeft =
      w.maxClaimAmount != null
        ? Math.max(0, Number(w.maxClaimAmount) - Number(w.amountClaimed ?? 0))
        : null;
    return {
      ...w,
      state,
      coverEnd: end,
      daysLeft: state === 'void' ? null : daysBetween(now, end),
      claimsLeft:
        w.maxClaimsAllowed != null ? Math.max(0, w.maxClaimsAllowed - w.claimsUsed) : null,
      amountLeft: capLeft != null ? Number(money(capLeft)) : null,
    };
  }

  claimView(c: WarrantyClaimRecord) {
    return {
      ...c,
      ageDays: daysBetween(new Date(c.claimDate), c.closedAt ?? c.resolvedAt ?? new Date()),
    };
  }
}
