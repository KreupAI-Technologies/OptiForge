import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { nextDocumentNumber } from '../../../common/numbering/document-sequence';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AssignInformationRequestDto,
  CreateInformationRequestDto,
  UpdateInformationRequestDto,
} from '../dto/information-request.dto';
import { CrmCustomer } from '../entities/crm-customer.entity';
import {
  InformationRequest,
  InformationRequestPriority,
  InformationRequestStatus,
} from '../entities/information-request.entity';
import { Lead } from '../entities/lead.entity';

const actor = () => TenantContext.current()?.username ?? 'system';

/** Working days to answer, by priority, when the caller gives no due date. */
export const RESPONSE_DAYS: Record<InformationRequestPriority, number> = {
  urgent: 1,
  high: 2,
  medium: 5,
  low: 10,
};

const OPEN: InformationRequestStatus[] = ['new', 'in_progress', 'awaiting_customer', 'responded'];

/** Adds working days (Mon-Fri) to a date. */
export function addWorkingDays(from: Date, days: number): Date {
  const d = new Date(from);
  let left = days;
  while (left > 0) {
    d.setDate(d.getDate() + 1);
    const wd = d.getDay();
    if (wd !== 0 && wd !== 6) left--;
  }
  return d;
}

export interface InformationRequestFilters {
  status?: string;
  customerId?: string;
  leadId?: string;
  assignedTo?: string;
  search?: string;
}

/** Customer and lead information requests with their answer workflow. */
@Injectable()
export class InformationRequestService {
  constructor(
    @InjectRepository(InformationRequest) private readonly repo: Repository<InformationRequest>,
    @InjectRepository(CrmCustomer) private readonly customers: Repository<CrmCustomer>,
    @InjectRepository(Lead) private readonly leads: Repository<Lead>,
    private readonly prisma: PrismaService,
  ) {}

  async findAll(f: InformationRequestFilters = {}) {
    const qb = this.repo.createQueryBuilder('r').orderBy('r.createdAt', 'DESC');
    if (f.status) {
      qb.andWhere('r.status IN (:...statuses)', {
        statuses: f.status.split(',').map((s) => s.trim()),
      });
    }
    if (f.customerId) qb.andWhere('r.customerId = :customerId', { customerId: f.customerId });
    if (f.leadId) qb.andWhere('r.leadId = :leadId', { leadId: f.leadId });
    if (f.assignedTo) qb.andWhere('r.assignedTo = :assignedTo', { assignedTo: f.assignedTo });
    if (f.search) {
      qb.andWhere(
        '(r.subject ILIKE :q OR r.requestNumber ILIKE :q OR r.customerName ILIKE :q OR r.leadName ILIKE :q OR r.contactName ILIKE :q)',
        { q: `%${f.search}%` },
      );
    }
    const rows = await qb.getMany();
    return rows.map((r) => this.view(r));
  }

  async stats() {
    const rows = await this.repo.find();
    const today = new Date().toISOString().slice(0, 10);
    const byStatus: Record<string, number> = {};
    for (const r of rows) byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
    const responded = rows.filter((r) => r.respondedAt);
    const hours = responded.map(
      (r) => (new Date(r.respondedAt!).getTime() - new Date(r.createdAt).getTime()) / 3_600_000,
    );
    const onTime = responded.filter(
      (r) => !r.dueDate || new Date(r.respondedAt!).toISOString().slice(0, 10) <= r.dueDate,
    ).length;
    return {
      total: rows.length,
      open: rows.filter((r) => OPEN.includes(r.status) && r.status !== 'responded').length,
      overdue: rows.filter((r) => this.isOverdue(r, today)).length,
      byStatus,
      averageResponseHours: hours.length
        ? Math.round((hours.reduce((s, h) => s + h, 0) / hours.length) * 10) / 10
        : null,
      onTimeRate: responded.length ? Math.round((onTime / responded.length) * 100) : null,
    };
  }

  async findOne(id: string) {
    return this.view(await this.load(id));
  }

  async create(dto: CreateInformationRequestDto) {
    if (!dto.customerId && !dto.leadId) {
      throw new BadRequestException('Pick the customer or the lead asking for information');
    }
    let customerName: string | null = null;
    let leadName: string | null = null;
    if (dto.customerId) {
      const c = await this.customers.findOne({ where: { id: dto.customerId } });
      if (!c) throw new BadRequestException('Customer not found');
      customerName = c.customerName;
    }
    if (dto.leadId) {
      const l = await this.leads.findOne({ where: { id: dto.leadId } });
      if (!l) throw new BadRequestException('Lead not found');
      leadName =
        [l.firstName, l.lastName].filter(Boolean).join(' ') || (l as any).companyName || null;
    }
    const priority = dto.priority ?? 'medium';
    const dueDate = dto.dueDate
      ? dto.dueDate.slice(0, 10)
      : addWorkingDays(new Date(), RESPONSE_DAYS[priority]).toISOString().slice(0, 10);
    const requestNumber = await nextDocumentNumber(this.repo, 'requestNumber', {
      prefix: `IR-${new Date().getFullYear()}-`,
      width: 4,
    });
    const by = actor();
    const status: InformationRequestStatus = dto.assignedTo ? 'in_progress' : 'new';
    const row = this.repo.create({
      requestNumber,
      subject: dto.subject.trim(),
      description: dto.description?.trim() || null,
      requestType: dto.requestType ?? 'product_info',
      channel: dto.channel ?? 'email',
      priority,
      status,
      customerId: dto.customerId ?? null,
      customerName,
      leadId: dto.leadId ?? null,
      leadName,
      contactName: dto.contactName ?? null,
      contactEmail: dto.contactEmail ?? null,
      contactPhone: dto.contactPhone ?? null,
      assignedTo: dto.assignedTo ?? null,
      dueDate,
      createdBy: by,
      history: [
        { at: new Date().toISOString(), by, action: 'created', to: status },
        ...(dto.assignedTo
          ? [{ at: new Date().toISOString(), by, action: 'assigned', note: dto.assignedTo }]
          : []),
      ],
    });
    return this.view(await this.repo.save(row));
  }

  async update(id: string, dto: UpdateInformationRequestDto) {
    const row = await this.load(id);
    if (!OPEN.includes(row.status)) {
      throw new BadRequestException(`A ${row.status} request can no longer be edited`);
    }
    const { dueDate, ...rest } = dto;
    Object.assign(row, rest);
    if (dueDate) row.dueDate = dueDate.slice(0, 10);
    row.history = [...row.history, { at: new Date().toISOString(), by: actor(), action: 'edited' }];
    return this.view(await this.repo.save(row));
  }

  async assign(id: string, dto: AssignInformationRequestDto) {
    const row = await this.load(id);
    this.expect(row, ['new', 'in_progress', 'awaiting_customer'], 'assign');
    row.assignedTo = dto.assignedTo.trim();
    return this.move(
      row,
      row.status === 'new' ? 'in_progress' : row.status,
      'assigned',
      row.assignedTo,
    );
  }

  async start(id: string) {
    const row = await this.load(id);
    this.expect(row, ['new', 'awaiting_customer'], 'start work on');
    if (!row.assignedTo) row.assignedTo = actor();
    return this.move(row, 'in_progress', 'started');
  }

  /** Waiting on the customer for clarification; the clock note says why. */
  async awaitCustomer(id: string, note?: string) {
    const row = await this.load(id);
    this.expect(row, ['in_progress'], 'put on hold');
    if (!note?.trim()) throw new BadRequestException('Say what the customer needs to clarify');
    return this.move(row, 'awaiting_customer', 'awaiting_customer', note.trim());
  }

  /**
   * Record the answer. It is also logged as an interaction on the customer
   * (or lead) so it shows on the Customer 360 timeline.
   */
  async respond(id: string, response: string) {
    const row = await this.load(id);
    this.expect(row, ['new', 'in_progress', 'awaiting_customer'], 'respond to');
    const by = actor();
    row.response = response.trim();
    row.respondedAt = new Date();
    row.respondedBy = by;
    if (!row.assignedTo) row.assignedTo = by;
    const saved = await this.move(row, 'responded', 'responded');
    await this.prisma.crmInteraction.create({
      data: {
        type: row.channel === 'phone' ? 'call' : row.channel === 'meeting' ? 'meeting' : 'email',
        subject: `Response to information request ${row.requestNumber}: ${row.subject}`,
        description: row.response,
        customerId: row.customerId,
        leadId: row.leadId,
        performedByName: by,
        contactPerson: row.contactName,
        outcome: 'information_provided',
        tags: ['information-request'],
        metadata: { informationRequestId: row.id, requestNumber: row.requestNumber },
        companyId: row.companyId ?? TenantContext.current()?.companyId ?? '',
      } as any,
    });
    return saved;
  }

  async close(id: string, note?: string) {
    const row = await this.load(id);
    this.expect(row, ['responded'], 'close');
    row.closedAt = new Date();
    row.closedBy = actor();
    return this.move(row, 'closed', 'closed', note?.trim() || undefined);
  }

  /** The customer came back: the answer was not enough. */
  async reopen(id: string, note?: string) {
    const row = await this.load(id);
    this.expect(row, ['responded', 'closed'], 'reopen');
    if (!note?.trim()) throw new BadRequestException('Say why the request is reopened');
    row.closedAt = null;
    row.closedBy = null;
    return this.move(row, 'in_progress', 'reopened', note.trim());
  }

  async cancel(id: string, reason: string) {
    const row = await this.load(id);
    this.expect(row, ['new', 'in_progress', 'awaiting_customer'], 'cancel');
    row.cancelReason = reason.trim();
    return this.move(row, 'cancelled', 'cancelled', row.cancelReason);
  }

  /** Only a request nobody has worked on yet can be deleted; cancel the others. */
  async remove(id: string) {
    const row = await this.load(id);
    if (row.status !== 'new') {
      throw new BadRequestException('Only new requests can be deleted; cancel this one instead');
    }
    await this.repo.delete(row.id);
    return { deleted: true };
  }

  private async load(id: string) {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Information request ${id} not found`);
    return row;
  }

  private expect(row: InformationRequest, allowed: InformationRequestStatus[], verb: string) {
    if (!allowed.includes(row.status)) {
      throw new BadRequestException(
        `Cannot ${verb} a request that is ${row.status.replace('_', ' ')}`,
      );
    }
  }

  private async move(
    row: InformationRequest,
    to: InformationRequestStatus,
    action: string,
    note?: string,
  ) {
    const from = row.status;
    row.status = to;
    row.history = [
      ...(row.history ?? []),
      { at: new Date().toISOString(), by: actor(), action, from, to, ...(note ? { note } : {}) },
    ];
    return this.view(await this.repo.save(row));
  }

  private isOverdue(r: InformationRequest, today: string) {
    return (
      !!r.dueDate &&
      ['new', 'in_progress', 'awaiting_customer'].includes(r.status) &&
      r.dueDate < today
    );
  }

  private view(r: InformationRequest) {
    return { ...r, isOverdue: this.isOverdue(r, new Date().toISOString().slice(0, 10)) };
  }
}
