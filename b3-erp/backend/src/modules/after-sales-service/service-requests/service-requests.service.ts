import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { nextDocumentNumber } from '../../../common/numbering/document-sequence';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { CrmCustomer } from '../../crm/entities/crm-customer.entity';
import {
  AssignServiceRequestDto,
  CloseServiceRequestDto,
  CreateServiceRequestDto,
  ResolveServiceRequestDto,
} from '../dto/create-service-request.dto';
import { SlaPolicyDto } from '../dto/sla-policy.dto';
import { UpdateServiceRequestDto } from '../dto/update-service-request.dto';
import { ServiceRequestEvent } from '../entities/service-request-event.entity';
import {
  ServiceRequestRecord,
  SrPriority,
  SrStatus,
} from '../entities/service-request-record.entity';
import { SlaEscalationStep, SlaPolicy } from '../entities/sla-policy.entity';
import { addSlaHours, DEFAULT_ESCALATION, DEFAULT_SLA, slaState } from './sla';

const actor = () => TenantContext.current()?.username ?? 'system';
const OPEN: SrStatus[] = ['open', 'acknowledged', 'in_progress', 'on_hold'];
const hoursBetween = (a: Date, b: Date) =>
  Math.round(((b.getTime() - a.getTime()) / 3_600_000) * 10) / 10;

export interface ServiceRequestFilters {
  status?: string;
  priority?: string;
  customerId?: string;
  assignedTo?: string;
  slaStatus?: string;
  escalated?: boolean;
  search?: string;
}

/**
 * After-sales service requests with their SLA and escalations, stored in
 * service_requests / service_request_history / sla_configurations.
 */
@Injectable()
export class ServiceRequestsService {
  constructor(
    @InjectRepository(ServiceRequestRecord) private readonly repo: Repository<ServiceRequestRecord>,
    @InjectRepository(ServiceRequestEvent) private readonly events: Repository<ServiceRequestEvent>,
    @InjectRepository(SlaPolicy) private readonly policies: Repository<SlaPolicy>,
    @InjectRepository(CrmCustomer) private readonly customers: Repository<CrmCustomer>,
  ) {}

  // ─── Requests ──────────────────────────────────────────────────────────────

  async create(dto: CreateServiceRequestDto) {
    let customerName = dto.customerName?.trim() || null;
    let contact = dto.contactPerson ?? null;
    let phone = dto.contactPhone ?? null;
    let email = dto.contactEmail ?? null;
    let address = dto.serviceAddress ?? null;
    if (dto.customerId) {
      const c = await this.customers.findOne({ where: { id: dto.customerId } });
      if (!c) throw new BadRequestException('Customer not found');
      customerName = c.customerName;
      contact = contact ?? c.contactPerson ?? null;
      phone = phone ?? c.phone ?? null;
      email = email ?? c.email ?? null;
      address = address ?? c.location ?? null;
    }
    if (!customerName) throw new BadRequestException('Pick the customer or enter their name');

    const priority: SrPriority = dto.priority ?? 'medium';
    const serviceType = dto.serviceType ?? 'repair';
    const now = new Date();
    const sla = await this.slaFor(priority, serviceType);
    const year = now.getFullYear();
    const requestNumber = await nextDocumentNumber(this.repo, 'requestNumber', {
      prefix: `SR-${year}-`,
      width: 5,
    });
    const row = this.repo.create({
      requestCode: requestNumber,
      requestNumber,
      requestDate: now,
      createdAt: now,
      requestType: serviceType,
      customerId: dto.customerId ?? null,
      customerName,
      customerContact: contact,
      customerPhone: phone,
      customerEmail: email,
      serviceAddress: address,
      productName: dto.productName ?? null,
      serialNumber: dto.serialNumber ?? null,
      issueCategory: dto.issueCategory ?? null,
      problemReported: dto.subject.trim(),
      issueDescription: dto.description?.trim() || dto.subject.trim(),
      priority,
      status: 'open',
      source: dto.channel ?? 'phone',
      slaPolicyId: sla.policyId,
      slaResponseDue: addSlaHours(now, sla.response, sla.businessHours),
      slaResolutionDue: addSlaHours(now, sla.resolution, sla.businessHours),
      scheduledDate: dto.preferredServiceDate ? new Date(dto.preferredServiceDate) : null,
      warrantyId: dto.warrantyId ?? null,
      contractId: dto.contractId ?? null,
      warrantyApplicable: !!dto.warrantyId,
      contractApplicable: !!dto.contractId,
      isBillable: dto.billable ?? !(dto.warrantyId || dto.contractId),
      createdBy: actor(),
    });
    const saved = await this.repo.save(row);
    await this.log(
      saved,
      'created',
      null,
      'open',
      sla.policyName ? `SLA: ${sla.policyName}` : 'Default SLA',
    );
    return this.view(saved);
  }

  async findAll(f: ServiceRequestFilters = {}) {
    const qb = this.repo
      .createQueryBuilder('r')
      .where('r.isActive = true')
      .orderBy('r.createdAt', 'DESC');
    if (f.status)
      qb.andWhere('r.status IN (:...st)', { st: f.status.split(',').map((s) => s.trim()) });
    if (f.priority)
      qb.andWhere('r.priority IN (:...pr)', { pr: f.priority.split(',').map((s) => s.trim()) });
    if (f.customerId) qb.andWhere('r.customerId = :cid', { cid: f.customerId });
    if (f.assignedTo) qb.andWhere('r.assignedTechnician = :tech', { tech: f.assignedTo });
    if (f.escalated) qb.andWhere('r.escalationLevel > 0');
    if (f.search) {
      qb.andWhere(
        '(r.requestNumber ILIKE :q OR r.customerName ILIKE :q OR r.problemReported ILIKE :q OR r.issueDescription ILIKE :q OR r.productName ILIKE :q)',
        { q: `%${f.search}%` },
      );
    }
    let rows = (await qb.getMany()).map((r) => this.view(r));
    if (f.slaStatus) {
      const wanted = f.slaStatus.split(',');
      rows = rows.filter((r) => wanted.includes(r.slaStatus));
    }
    return rows;
  }

  async findOne(id: string) {
    const r = await this.load(id);
    const history = await this.events.find({
      where: { serviceRequestId: r.id },
      order: { performedAt: 'ASC' },
    });
    return { ...this.view(r), history };
  }

  async update(id: string, dto: UpdateServiceRequestDto) {
    const r = await this.load(id);
    this.expect(r, OPEN, 'edit');
    const changes: string[] = [];
    const map: Array<[keyof UpdateServiceRequestDto, keyof ServiceRequestRecord]> = [
      ['subject', 'problemReported'],
      ['description', 'issueDescription'],
      ['serviceType', 'requestType'],
      ['channel', 'source'],
      ['contactPerson', 'customerContact'],
      ['contactPhone', 'customerPhone'],
      ['contactEmail', 'customerEmail'],
      ['serviceAddress', 'serviceAddress'],
      ['issueCategory', 'issueCategory'],
      ['productName', 'productName'],
      ['serialNumber', 'serialNumber'],
      ['diagnosisNotes', 'diagnosisNotes'],
    ];
    for (const [from, to] of map) {
      if (dto[from] !== undefined && (r as any)[to] !== dto[from]) {
        (r as any)[to] = dto[from];
        changes.push(String(from));
      }
    }
    if (dto.billable !== undefined) r.isBillable = dto.billable;
    if (dto.scheduledDate) r.scheduledDate = new Date(dto.scheduledDate);
    if (dto.priority && dto.priority !== r.priority) {
      // A new priority restarts the clock against that priority's SLA, from when the request came in.
      const sla = await this.slaFor(dto.priority, r.requestType);
      changes.push(`priority ${r.priority} -> ${dto.priority}`);
      r.priority = dto.priority;
      r.slaPolicyId = sla.policyId;
      r.slaResponseDue = addSlaHours(r.createdAt, sla.response, sla.businessHours);
      r.slaResolutionDue = addSlaHours(r.createdAt, sla.resolution, sla.businessHours);
    }
    const saved = await this.repo.save(r);
    if (changes.length) await this.log(saved, 'updated', r.status, r.status, changes.join(', '));
    return this.view(saved);
  }

  /** First response to the customer: stops the response clock. */
  async acknowledge(id: string, note?: string) {
    const r = await this.load(id);
    this.expect(r, ['open'], 'acknowledge');
    this.firstResponse(r);
    return this.move(r, 'acknowledged', 'acknowledged', note);
  }

  async assign(id: string, dto: AssignServiceRequestDto) {
    const r = await this.load(id);
    this.expect(r, OPEN, 'assign');
    r.assignedTechnician = dto.technician.trim();
    r.assignedTechnicianId = dto.technicianId ?? null;
    r.assignedTeam = dto.team ?? r.assignedTeam;
    r.assignedAt = new Date();
    if (dto.scheduledDate) r.scheduledDate = new Date(dto.scheduledDate);
    const to: SrStatus = r.status === 'open' ? 'acknowledged' : r.status;
    if (r.status === 'open') this.firstResponse(r);
    return this.move(
      r,
      to,
      'assigned',
      `${r.assignedTechnician}${dto.team ? ` (${dto.team})` : ''}`,
    );
  }

  async start(id: string) {
    const r = await this.load(id);
    this.expect(r, ['open', 'acknowledged'], 'start work on');
    if (!r.assignedTechnician) throw new BadRequestException('Assign a technician first');
    if (r.status === 'open') this.firstResponse(r);
    r.startedAt = r.startedAt ?? new Date();
    return this.move(r, 'in_progress', 'started');
  }

  async hold(id: string, reason: string) {
    const r = await this.load(id);
    this.expect(r, ['in_progress'], 'put on hold');
    r.onHoldReason = reason.trim();
    return this.move(r, 'on_hold', 'on_hold', r.onHoldReason);
  }

  async resume(id: string, note?: string) {
    const r = await this.load(id);
    this.expect(r, ['on_hold'], 'resume');
    r.onHoldReason = null;
    return this.move(r, 'in_progress', 'resumed', note);
  }

  async resolve(id: string, dto: ResolveServiceRequestDto) {
    const r = await this.load(id);
    this.expect(r, ['acknowledged', 'in_progress', 'on_hold'], 'resolve');
    const now = new Date();
    if (!r.acknowledgedAt) this.firstResponse(r);
    r.resolution = dto.resolution.trim();
    r.rootCause = dto.rootCause?.trim() || r.rootCause;
    r.partsUsed = dto.partsUsed?.length ? dto.partsUsed : r.partsUsed;
    r.laborHours = dto.laborHours != null ? String(dto.laborHours) : r.laborHours;
    r.completedAt = now;
    r.startedAt = r.startedAt ?? now;
    if (r.slaResolutionDue && now > new Date(r.slaResolutionDue)) r.slaBreached = true;
    r.onHoldReason = null;
    return this.move(r, 'resolved', 'resolved', r.resolution);
  }

  /** Customer confirmed the fix. */
  async close(id: string, dto: CloseServiceRequestDto) {
    const r = await this.load(id);
    this.expect(r, ['resolved'], 'close');
    r.closedAt = new Date();
    r.closureNotes = dto.closureNotes?.trim() || null;
    if (dto.customerRating) r.customerRating = dto.customerRating;
    if (dto.customerFeedback) r.customerFeedback = dto.customerFeedback.trim();
    return this.move(r, 'closed', 'closed', r.closureNotes ?? undefined);
  }

  /** The fix did not hold. The original due date stays, so a late fix counts as breached. */
  async reopen(id: string, reason: string) {
    const r = await this.load(id);
    this.expect(r, ['resolved', 'closed'], 'reopen');
    r.completedAt = null;
    r.closedAt = null;
    r.resolution = null;
    return this.move(r, 'in_progress', 'reopened', reason.trim());
  }

  async cancel(id: string, reason: string) {
    const r = await this.load(id);
    this.expect(r, OPEN, 'cancel');
    r.cancellationReason = reason.trim();
    return this.move(r, 'cancelled', 'cancelled', r.cancellationReason);
  }

  async addNote(id: string, note: string) {
    const r = await this.load(id);
    await this.log(r, 'note_added', r.status, r.status, note.trim());
    return this.findOne(id);
  }

  /** Manual escalation, one level up. */
  async escalate(id: string, reason: string, escalateTo?: string) {
    const r = await this.load(id);
    this.expect(r, OPEN, 'escalate');
    return this.raise(r, r.escalationLevel + 1, reason.trim(), escalateTo ?? null);
  }

  /**
   * Automatic escalations: every open request whose elapsed share of the
   * resolution time has reached a step of its SLA policy (default 75% -> level
   * 1, 100% -> level 2) is raised to that level. Also flags breached response
   * and resolution SLAs. Safe to run repeatedly.
   */
  async runEscalations(now = new Date()) {
    const open = await this.repo.find({ where: { status: In(OPEN), isActive: true } });
    const policyIds = [...new Set(open.map((r) => r.slaPolicyId).filter((x): x is string => !!x))];
    const policies = policyIds.length
      ? await this.policies.find({ where: { id: In(policyIds) } })
      : [];
    const steps = (r: ServiceRequestRecord): SlaEscalationStep[] =>
      policies.find((p) => p.id === r.slaPolicyId)?.escalationRules?.length
        ? policies.find((p) => p.id === r.slaPolicyId)!.escalationRules!
        : DEFAULT_ESCALATION;
    const escalated: string[] = [];
    let breachesFlagged = 0;
    for (const r of open) {
      let dirty = false;
      if (
        !r.acknowledgedAt &&
        r.slaResponseDue &&
        now > new Date(r.slaResponseDue) &&
        !r.responseBreached
      ) {
        r.responseBreached = true;
        dirty = true;
      }
      if (r.slaResolutionDue && now > new Date(r.slaResolutionDue) && !r.slaBreached) {
        r.slaBreached = true;
        dirty = true;
        breachesFlagged++;
      }
      if (r.status !== 'on_hold' && r.slaResolutionDue) {
        const start = new Date(r.createdAt).getTime();
        const share =
          (now.getTime() - start) / Math.max(1, new Date(r.slaResolutionDue).getTime() - start);
        const reached = steps(r)
          .filter((s) => share >= s.atPercent && s.level > r.escalationLevel)
          .sort((a, b) => b.level - a.level)[0];
        if (reached) {
          await this.raise(
            r,
            reached.level,
            `SLA ${Math.round(reached.atPercent * 100)}% of resolution time elapsed`,
            reached.notifyTo ?? null,
            'system',
          );
          escalated.push(r.requestNumber);
          continue;
        }
      }
      if (dirty) await this.repo.save(r);
    }
    return { checked: open.length, escalated, breachesFlagged };
  }

  async remove(id: string) {
    const r = await this.load(id);
    if (r.status !== 'open' || r.acknowledgedAt) {
      throw new BadRequestException(
        'Only an untouched open request can be deleted; cancel it instead',
      );
    }
    r.isActive = false;
    await this.repo.save(r);
    await this.log(r, 'deleted', r.status, r.status);
    return { deleted: true };
  }

  // ─── SLA dashboard ─────────────────────────────────────────────────────────

  async slaDashboard() {
    const all = (await this.repo.find({ where: { isActive: true } })).map((r) => this.view(r));
    const open = all.filter((r) => OPEN.includes(r.status));
    const done = all.filter((r) => r.completedAt);
    const responded = all.filter((r) => r.responseTimeHours != null);
    const avg = (xs: number[]) =>
      xs.length ? Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 10) / 10 : 0;
    const met = done.filter((r) => r.slaStatus === 'met').length;
    const byPriority: Record<
      string,
      { total: number; open: number; breached: number; compliance: number | null }
    > = {};
    for (const p of ['critical', 'high', 'medium', 'low']) {
      const rows = all.filter((r) => r.priority === p);
      const fin = rows.filter((r) => r.completedAt);
      byPriority[p] = {
        total: rows.length,
        open: rows.filter((r) => OPEN.includes(r.status)).length,
        breached: rows.filter((r) => r.slaStatus === 'breached').length,
        compliance: fin.length
          ? Math.round((fin.filter((r) => r.slaStatus === 'met').length / fin.length) * 100)
          : null,
      };
    }
    const byStatus: Record<string, number> = {};
    for (const r of all) byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
    return {
      totalRequests: all.length,
      openRequests: open.length,
      atRisk: open.filter((r) => r.slaStatus === 'at_risk').length,
      breachedOpen: open.filter((r) => r.slaStatus === 'breached').length,
      escalatedOpen: open.filter((r) => r.escalationLevel > 0).length,
      responseBreaches: all.filter((r) => r.responseBreached).length,
      slaComplianceRate: done.length ? Math.round((met / done.length) * 1000) / 10 : null,
      responseComplianceRate: responded.length
        ? Math.round(
            (responded.filter((r) => !r.responseBreached).length / responded.length) * 1000,
          ) / 10
        : null,
      averageResponseHours: avg(responded.map((r) => r.responseTimeHours!)),
      averageResolutionHours: avg(done.map((r) => r.resolutionTimeHours!)),
      byPriority,
      byStatus,
      watchList: open
        .filter((r) => r.slaStatus !== 'on_track' || r.escalationLevel > 0)
        .sort((a, b) => String(a.slaResolutionDue).localeCompare(String(b.slaResolutionDue)))
        .slice(0, 25),
    };
  }

  // ─── SLA policies ──────────────────────────────────────────────────────────

  async listPolicies() {
    const rows = await this.policies.find({ order: { priority: 'ASC', slaName: 'ASC' } });
    return { policies: rows, defaults: DEFAULT_SLA, defaultEscalation: DEFAULT_ESCALATION };
  }

  async createPolicy(dto: SlaPolicyDto) {
    this.checkPolicy(dto);
    const slaCode = await nextDocumentNumber(this.policies, 'slaCode', {
      prefix: 'SLA-',
      width: 3,
    });
    const row = this.policies.create({
      slaCode,
      slaName: dto.name.trim(),
      description: dto.description ?? null,
      priority: dto.priority,
      serviceType: dto.serviceType ?? null,
      responseTimeHours: dto.responseTimeHours,
      resolutionTimeHours: dto.resolutionTimeHours,
      responseBusinessHours: dto.businessHours ?? false,
      resolutionBusinessHours: dto.businessHours ?? false,
      escalationRules: dto.escalationRules ?? null,
      isActive: dto.isActive ?? true,
    });
    return this.policies.save(row);
  }

  async updatePolicy(id: string, dto: SlaPolicyDto) {
    this.checkPolicy(dto);
    const row = await this.policies.findOne({ where: { id } });
    if (!row) throw new NotFoundException('SLA policy not found');
    Object.assign(row, {
      slaName: dto.name.trim(),
      description: dto.description ?? null,
      priority: dto.priority,
      serviceType: dto.serviceType ?? null,
      responseTimeHours: dto.responseTimeHours,
      resolutionTimeHours: dto.resolutionTimeHours,
      responseBusinessHours: dto.businessHours ?? false,
      resolutionBusinessHours: dto.businessHours ?? false,
      escalationRules: dto.escalationRules ?? null,
      isActive: dto.isActive ?? row.isActive,
    });
    return this.policies.save(row);
  }

  async removePolicy(id: string) {
    const row = await this.policies.findOne({ where: { id } });
    if (!row) throw new NotFoundException('SLA policy not found');
    const inUse = await this.repo.count({ where: { slaPolicyId: id } });
    if (inUse) {
      row.isActive = false;
      await this.policies.save(row);
      return { deactivated: true, usedBy: inUse };
    }
    await this.policies.delete(row.id);
    return { deleted: true };
  }

  // ─── internals ─────────────────────────────────────────────────────────────

  private checkPolicy(dto: SlaPolicyDto) {
    if (dto.resolutionTimeHours < dto.responseTimeHours) {
      throw new BadRequestException('Resolution time cannot be shorter than response time');
    }
    const levels = (dto.escalationRules ?? []).map((s) => s.level);
    if (new Set(levels).size !== levels.length)
      throw new BadRequestException('Each escalation level only once');
  }

  /** The most specific active policy: priority + service type, then priority alone. */
  private async slaFor(priority: string, serviceType: string) {
    const rows = await this.policies.find({ where: { priority, isActive: true } });
    const p = rows.find((x) => x.serviceType === serviceType) ?? rows.find((x) => !x.serviceType);
    if (p) {
      return {
        policyId: p.id,
        policyName: p.slaName,
        response: p.responseTimeHours,
        resolution: p.resolutionTimeHours,
        businessHours: p.resolutionBusinessHours,
      };
    }
    const d = DEFAULT_SLA[priority as SrPriority] ?? DEFAULT_SLA.medium;
    return {
      policyId: null,
      policyName: null,
      response: d.response,
      resolution: d.resolution,
      businessHours: false,
    };
  }

  private firstResponse(r: ServiceRequestRecord) {
    if (r.acknowledgedAt) return;
    r.acknowledgedAt = new Date();
    if (r.slaResponseDue && r.acknowledgedAt > new Date(r.slaResponseDue))
      r.responseBreached = true;
  }

  private async raise(
    r: ServiceRequestRecord,
    level: number,
    reason: string,
    to: string | null,
    by = actor(),
  ) {
    r.escalationLevel = level;
    r.escalatedAt = new Date();
    r.escalationReason = reason;
    r.escalatedTo = to ?? r.escalatedTo;
    if (r.slaResolutionDue && new Date() > new Date(r.slaResolutionDue)) r.slaBreached = true;
    const saved = await this.repo.save(r);
    await this.log(
      saved,
      'escalated',
      r.status,
      r.status,
      `Level ${level}${to ? ` to ${to}` : ''}: ${reason}`,
      by,
    );
    return this.view(saved);
  }

  private async load(id: string) {
    const r = await this.repo.findOne({ where: { id, isActive: true } });
    if (!r) throw new NotFoundException(`Service request ${id} not found`);
    return r;
  }

  private expect(r: ServiceRequestRecord, allowed: SrStatus[], verb: string) {
    if (!allowed.includes(r.status)) {
      throw new BadRequestException(
        `Cannot ${verb} a request that is ${r.status.replace('_', ' ')}`,
      );
    }
  }

  private async move(r: ServiceRequestRecord, to: SrStatus, action: string, note?: string) {
    const from = r.status;
    r.status = to;
    const saved = await this.repo.save(r);
    await this.log(saved, action, from, to, note);
    return this.view(saved);
  }

  private async log(
    r: ServiceRequestRecord,
    action: string,
    from: string | null,
    to: string | null,
    notes?: string | null,
    by = actor(),
  ) {
    await this.events.save(
      this.events.create({
        serviceRequestId: r.id,
        action,
        previousStatus: from,
        newStatus: to,
        notes: notes ?? null,
        performedBy: by,
        performedAt: new Date(),
      }),
    );
  }

  view(r: ServiceRequestRecord) {
    const now = new Date();
    const responseTimeHours = r.acknowledgedAt
      ? hoursBetween(new Date(r.createdAt), new Date(r.acknowledgedAt))
      : null;
    const resolutionTimeHours = r.completedAt
      ? hoursBetween(new Date(r.createdAt), new Date(r.completedAt))
      : null;
    const state = slaState(r, now);
    const remaining =
      r.slaResolutionDue && !r.completedAt && OPEN.includes(r.status)
        ? hoursBetween(now, new Date(r.slaResolutionDue))
        : null;
    return {
      ...r,
      subject: r.problemReported ?? r.issueDescription,
      serviceType: r.requestType,
      channel: r.source,
      slaStatus: state,
      responseTimeHours,
      resolutionTimeHours,
      hoursToResolutionDue: remaining,
      isOverdue: state === 'breached' && OPEN.includes(r.status),
    };
  }
}
