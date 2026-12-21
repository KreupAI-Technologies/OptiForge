import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { TenantContext } from '../../../common/tenancy';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateCarrierContractDto,
  UpdateCarrierContractDto,
  UpdateCarrierRateDto,
} from '../dto/carrier-contract.dto';
import { carrierRateOut, requireCompany } from '../mappers/logistics-masters.mapper';

/** Contract lifecycle: draft -> pending_approval -> active -> expired | terminated. */
export type ContractStatus = 'draft' | 'pending_approval' | 'active' | 'expired' | 'terminated';

/** Days before the end date that an active contract counts as expiring. */
export const EXPIRY_WINDOW_DAYS = 90;
/** An active contract is due a rate review once a year from its start or last approval. */
export const RATE_REVIEW_DAYS = 365;

const DAY = 86_400_000;
const actor = () =>
  TenantContext.current()?.username ?? TenantContext.current()?.userId ?? 'system';
const startOfToday = () => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d;
};
const num = (v: Prisma.Decimal | number | null | undefined) => (v == null ? 0 : Number(v));
const isoDay = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);

type ContractRow = Prisma.CarrierContractGetPayload<{ include: { carrier: true } }>;

function slaText(sla: Prisma.JsonValue | null): string {
  if (sla == null) return '';
  if (typeof sla === 'string') return sla;
  if (typeof sla === 'object' && !Array.isArray(sla) && typeof (sla as any).text === 'string') {
    return (sla as any).text;
  }
  return JSON.stringify(sla);
}

/** The shape the carrier contracts screen reads. */
export function contractView(c: ContractRow, today = startOfToday()) {
  const daysToExpiry = Math.ceil((c.endDate.getTime() - today.getTime()) / DAY);
  const reviewFrom = c.approvedAt ?? c.startDate;
  const expiring = c.status === 'active' && daysToExpiry >= 0 && daysToExpiry <= EXPIRY_WINDOW_DAYS;
  return {
    id: c.id,
    contractNo: c.contractCode,
    name: c.contractName,
    carrierId: c.carrierId,
    carrier: c.carrier?.carrierName ?? '',
    type: c.contractType,
    startDate: isoDay(c.startDate),
    endDate: isoDay(c.endDate),
    value: num(c.minimumGuarantee),
    volumeCommitment: c.volumeCommitment == null ? null : num(c.volumeCommitment),
    volumeUnit: c.volumeUnit,
    paymentTerms: c.paymentTerms,
    creditDays: c.creditDays,
    liabilityLimit: c.liabilityLimit == null ? null : num(c.liabilityLimit),
    penaltyClause: c.penaltyClause,
    specialTerms: c.specialTerms,
    sla: slaText(c.slaTerms),
    autoRenew: c.autoRenew,
    status: c.status as ContractStatus,
    expiring,
    daysToExpiry,
    reviewDue:
      c.status === 'active' && today.getTime() - reviewFrom.getTime() >= RATE_REVIEW_DAYS * DAY,
    renewalStatus: c.autoRenew ? 'Auto-Renew' : 'Manual',
    approvedBy: c.approvedBy,
    approvedAt: c.approvedAt,
    terminatedBy: c.terminatedBy,
    terminatedAt: c.terminatedAt,
    terminationReason: c.terminationReason,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

/**
 * Carrier contracts and rate cards (Prisma, company-scoped by PrismaService).
 * A contract is drafted, sent for approval, approved into force, and later
 * expires on its end date, is terminated with a reason, or is renewed into
 * a new draft for the following period.
 */
@Injectable()
export class CarrierContractService {
  constructor(private readonly prisma: PrismaService) {}

  carriers() {
    return this.prisma.carrier
      .findMany({ where: { isActive: true }, orderBy: { carrierName: 'asc' } })
      .then((rows) =>
        rows.map((c) => ({
          id: c.id,
          code: c.carrierCode,
          name: c.carrierName,
          type: c.carrierType,
          status: c.status,
        })),
      );
  }

  /** Active contracts whose end date has passed become expired. */
  private async expireLapsed() {
    await this.prisma.carrierContract.updateMany({
      where: { status: 'active', endDate: { lt: startOfToday() } },
      data: { status: 'expired' },
    });
  }

  async list(filters: { status?: string; carrier?: string } = {}) {
    await this.expireLapsed();
    const rows = await this.prisma.carrierContract.findMany({
      where: {
        isActive: true,
        ...(filters.status && filters.status !== 'expiring' ? { status: filters.status } : {}),
        ...(filters.carrier ? { carrier: { carrierName: filters.carrier } } : {}),
      },
      include: { carrier: true },
      orderBy: { startDate: 'desc' },
    });
    const views = rows.map((r) => contractView(r));
    return filters.status === 'expiring' ? views.filter((v) => v.expiring) : views;
  }

  private async load(id: string): Promise<ContractRow> {
    const row = await this.prisma.carrierContract.findFirst({
      where: { id },
      include: { carrier: true },
    });
    if (!row) throw new NotFoundException('Carrier contract not found');
    return row;
  }

  async get(id: string) {
    await this.expireLapsed();
    return contractView(await this.load(id));
  }

  private dates(start: string | Date, end: string | Date) {
    const s = new Date(start);
    const e = new Date(end);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()))
      throw new BadRequestException('Invalid dates');
    if (e <= s) throw new BadRequestException('The end date must be after the start date');
    return { startDate: s, endDate: e };
  }

  private async nextCode(): Promise<string> {
    const prefix = `CC-${new Date().getUTCFullYear()}-`;
    const last = await this.prisma.carrierContract.findFirst({
      where: { contractCode: { startsWith: prefix } },
      orderBy: { contractCode: 'desc' },
      select: { contractCode: true },
    });
    const n = last ? Number(last.contractCode.slice(prefix.length)) || 0 : 0;
    return `${prefix}${String(n + 1).padStart(4, '0')}`;
  }

  private fields(dto: UpdateCarrierContractDto) {
    const out: Record<string, unknown> = {};
    const copy = [
      'contractName',
      'contractType',
      'autoRenew',
      'minimumGuarantee',
      'volumeCommitment',
      'volumeUnit',
      'paymentTerms',
      'creditDays',
      'liabilityLimit',
      'penaltyClause',
      'specialTerms',
    ] as const;
    for (const k of copy) if (dto[k] !== undefined) out[k] = dto[k];
    if (dto.sla !== undefined) out.slaTerms = dto.sla ? { text: dto.sla } : Prisma.DbNull;
    return out;
  }

  async create(dto: CreateCarrierContractDto) {
    const companyId = requireCompany();
    const carrier = await this.prisma.carrier.findFirst({ where: { id: dto.carrierId } });
    if (!carrier) throw new BadRequestException('Carrier not found');
    if (carrier.status !== 'active')
      throw new BadRequestException(`${carrier.carrierName} is ${carrier.status}`);
    const row = await this.prisma.carrierContract.create({
      data: {
        ...(this.fields(dto) as any),
        ...this.dates(dto.startDate, dto.endDate),
        carrierId: carrier.id,
        contractCode: await this.nextCode(),
        status: 'draft',
        companyId,
      },
      include: { carrier: true },
    });
    return contractView(row);
  }

  async update(id: string, dto: UpdateCarrierContractDto) {
    const c = await this.load(id);
    if (c.status !== 'draft') {
      throw new BadRequestException(
        `A ${c.status.replace('_', ' ')} contract cannot be edited; only drafts can`,
      );
    }
    const data: Record<string, unknown> = this.fields(dto);
    if (dto.startDate !== undefined || dto.endDate !== undefined) {
      Object.assign(data, this.dates(dto.startDate ?? c.startDate, dto.endDate ?? c.endDate));
    }
    if (dto.carrierId !== undefined && dto.carrierId !== c.carrierId) {
      const carrier = await this.prisma.carrier.findFirst({ where: { id: dto.carrierId } });
      if (!carrier) throw new BadRequestException('Carrier not found');
      data.carrierId = carrier.id;
    }
    const row = await this.prisma.carrierContract.update({
      where: { id },
      data: data as any,
      include: { carrier: true },
    });
    return contractView(row);
  }

  private async move(
    id: string,
    from: ContractStatus[],
    data: Record<string, unknown>,
    verb: string,
  ) {
    const c = await this.load(id);
    if (!from.includes(c.status as ContractStatus)) {
      throw new BadRequestException(`Cannot ${verb} a ${c.status.replace('_', ' ')} contract`);
    }
    // Guarded update: a concurrent transition makes this match nothing.
    const res = await this.prisma.carrierContract.updateMany({
      where: { id, status: c.status },
      data: data as any,
    });
    if (res.count !== 1)
      throw new BadRequestException('The contract changed meanwhile; reload and try again');
    return contractView(await this.load(id));
  }

  submit(id: string) {
    return this.move(id, ['draft'], { status: 'pending_approval' }, 'submit');
  }

  reject(id: string) {
    return this.move(id, ['pending_approval'], { status: 'draft' }, 'send back');
  }

  async approve(id: string) {
    const c = await this.load(id);
    if (c.endDate < startOfToday())
      throw new BadRequestException('This contract has already ended');
    // One contract of a type in force per carrier for any given day.
    const clash = await this.prisma.carrierContract.findFirst({
      where: {
        id: { not: id },
        carrierId: c.carrierId,
        contractType: c.contractType,
        status: 'active',
        startDate: { lte: c.endDate },
        endDate: { gte: c.startDate },
      },
    });
    if (clash) {
      throw new BadRequestException(
        `${clash.contractCode} already covers ${c.carrier?.carrierName ?? 'this carrier'} for an overlapping period`,
      );
    }
    return this.move(
      id,
      ['pending_approval'],
      { status: 'active', approvedBy: actor(), approvedAt: new Date() },
      'approve',
    );
  }

  terminate(id: string, reason: string) {
    return this.move(
      id,
      ['active', 'pending_approval'],
      {
        status: 'terminated',
        terminatedBy: actor(),
        terminatedAt: new Date(),
        terminationReason: reason,
      },
      'terminate',
    );
  }

  /** Draft the next period's contract with the same terms. */
  async renew(id: string) {
    await this.expireLapsed();
    const c = await this.load(id);
    if (!['active', 'expired'].includes(c.status)) {
      throw new BadRequestException(
        `Only active or expired contracts can be renewed, not ${c.status}`,
      );
    }
    const startDate = new Date(c.endDate.getTime() + DAY);
    const endDate = new Date(startDate.getTime() + (c.endDate.getTime() - c.startDate.getTime()));
    const existing = await this.prisma.carrierContract.findFirst({
      where: {
        carrierId: c.carrierId,
        contractType: c.contractType,
        status: { in: ['draft', 'pending_approval', 'active'] },
        startDate: { lte: endDate },
        endDate: { gte: startDate },
      },
    });
    if (existing)
      throw new BadRequestException(`${existing.contractCode} already covers the renewal period`);
    const row = await this.prisma.carrierContract.create({
      data: {
        contractCode: await this.nextCode(),
        carrierId: c.carrierId,
        contractName: c.contractName,
        contractType: c.contractType,
        startDate,
        endDate,
        autoRenew: c.autoRenew,
        volumeCommitment: c.volumeCommitment,
        volumeUnit: c.volumeUnit,
        minimumGuarantee: c.minimumGuarantee,
        paymentTerms: c.paymentTerms,
        creditDays: c.creditDays,
        penaltyClause: c.penaltyClause,
        slaTerms: c.slaTerms ?? Prisma.DbNull,
        insuranceRequirements: c.insuranceRequirements ?? Prisma.DbNull,
        liabilityLimit: c.liabilityLimit,
        specialTerms: c.specialTerms,
        status: 'draft',
        companyId: c.companyId,
      },
      include: { carrier: true },
    });
    return contractView(row);
  }

  // Rate cards
  async updateRate(id: string, dto: UpdateCarrierRateDto) {
    const r = await this.prisma.carrierRate.findFirst({ where: { id } });
    if (!r) throw new NotFoundException('Carrier rate not found');
    const minW = dto.minWeight ?? (r.weightFrom == null ? null : Number(r.weightFrom));
    const maxW = dto.maxWeight ?? (r.weightTo == null ? null : Number(r.weightTo));
    if (minW != null && maxW != null && maxW > 0 && maxW < minW) {
      throw new BadRequestException('Max weight must not be below min weight');
    }
    const from = dto.effectiveFrom ? new Date(dto.effectiveFrom) : r.effectiveFrom;
    const to =
      dto.effectiveTo !== undefined
        ? dto.effectiveTo
          ? new Date(dto.effectiveTo)
          : null
        : r.effectiveTo;
    if (to && to < from)
      throw new BadRequestException('Effective to must be on or after effective from');
    const data: Prisma.CarrierRateUpdateInput = {
      ...(dto.baseRate !== undefined ? { baseRate: dto.baseRate } : {}),
      ...(dto.perKgRate !== undefined ? { ratePerKg: dto.perKgRate } : {}),
      ...(dto.fuelSurcharge !== undefined ? { fuelSurchargePercent: dto.fuelSurcharge } : {}),
      ...(dto.minWeight !== undefined ? { weightFrom: dto.minWeight } : {}),
      ...(dto.maxWeight !== undefined ? { weightTo: dto.maxWeight } : {}),
      ...(dto.serviceType !== undefined ? { serviceType: dto.serviceType } : {}),
      effectiveFrom: from,
      effectiveTo: to,
      ...(dto.isActive !== undefined
        ? { isActive: dto.isActive, status: dto.isActive ? 'active' : 'inactive' }
        : {}),
      // A changed rate needs approving again.
      approvedBy: null,
      approvedAt: null,
    };
    const row = await this.prisma.carrierRate.update({
      where: { id },
      data,
      include: { carrier: true },
    });
    return carrierRateOut(row);
  }
}
