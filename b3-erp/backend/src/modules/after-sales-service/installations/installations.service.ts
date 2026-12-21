import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, In, Not, Repository } from 'typeorm';
import { nextDocumentNumber } from '../../../common/numbering/document-sequence';
import { CrmCustomer } from '../../crm/entities/crm-customer.entity';
import { actor, daysBetween, pushEvent, startOfDay } from '../common/after-sales-util';
import {
  CancelInstallationDto,
  CompleteInstallationDto,
  CreateInstallationDto,
  HandoverInstallationDto,
  InstallationItemDto,
  InstallationProgressDto,
  ScheduleInstallationDto,
  SiteSurveyDto,
  UpdateInstallationDto,
} from '../dto/installation.dto';
import { FieldServiceJobRecord } from '../entities/field-service-job.entity';
import {
  INSTALL_STEPS,
  InstallationItem,
  InstallationRecord,
  InstallationState,
  InstallStep,
  SITE_CHECKS,
} from '../entities/installation-record.entity';
import { Technician } from '../entities/technician.entity';
import { WarrantiesService } from '../warranties/warranties.service';

const EDITABLE: InstallationState[] = ['pending', 'scheduled'];
const BOOKED: InstallationState[] = ['scheduled', 'in_progress'];
const UNAVAILABLE = ['off_duty', 'on_leave'];

const items = (list: InstallationItemDto[]): InstallationItem[] =>
  list.map((i) => ({
    productName: i.productName.trim(),
    productCode: i.productCode?.trim() || null,
    quantity: i.quantity,
    serialNumber: i.serialNumber?.trim() || null,
    warrantyMonths: i.warrantyMonths ?? null,
    warrantyId: null,
  }));

/**
 * One line per installed unit: a line of three ovens becomes three lines of
 * one, so every unit gets its own serial number and warranty. Deterministic,
 * so line indexes shown once the job is under way match the ones completion
 * takes serials by. A serial already on a multi-unit line stays on its first unit.
 */
export const perUnit = (list: InstallationItem[]): InstallationItem[] =>
  list.flatMap((i) =>
    i.quantity > 1
      ? Array.from({ length: i.quantity }, (_, n) => ({
          ...i,
          quantity: 1,
          serialNumber: n === 0 ? (i.serialNumber ?? null) : null,
          warrantyId: n === 0 ? (i.warrantyId ?? null) : null,
        }))
      : [{ ...i }],
  );

@Injectable()
export class InstallationsService {
  constructor(
    @InjectRepository(InstallationRecord) private readonly repo: Repository<InstallationRecord>,
    @InjectRepository(Technician) private readonly technicians: Repository<Technician>,
    @InjectRepository(FieldServiceJobRecord)
    private readonly jobs: Repository<FieldServiceJobRecord>,
    @InjectRepository(CrmCustomer) private readonly customers: Repository<CrmCustomer>,
    private readonly warranties: WarrantiesService,
  ) {}

  // ─── Register ──────────────────────────────────────────────────────────────

  async create(dto: CreateInstallationDto) {
    const it = items(dto.equipmentItems);
    const row = this.repo.create({
      installationAddress: dto.installationAddress.trim(),
      equipmentItems: it,
      totalItems: it.reduce((s, i) => s + i.quantity, 0),
      status: 'pending',
      stepsDone: [],
      timeline: [],
      createdBy: actor(),
      ...this.fields(dto),
    });
    await this.setCustomer(row, dto.customerId, dto.customerName);
    const number = await nextDocumentNumber(this.repo, 'installationNumber', {
      prefix: `INS-${new Date().getFullYear()}-`,
      width: 5,
    });
    row.installationNumber = number;
    row.installationCode = number;
    pushEvent(row, 'registered', `${row.totalItems} unit(s)`);
    return this.view(await this.repo.save(row));
  }

  async update(id: string, dto: UpdateInstallationDto) {
    const row = await this.load(id);
    this.expect(row, EDITABLE, 'edited');
    Object.assign(row, this.fields(dto));
    if (dto.installationAddress) row.installationAddress = dto.installationAddress.trim();
    if (dto.equipmentItems) {
      row.equipmentItems = items(dto.equipmentItems);
      row.totalItems = row.equipmentItems.reduce((s, i) => s + i.quantity, 0);
    }
    pushEvent(row, 'updated');
    return this.view(await this.repo.save(row));
  }

  // ─── Site survey and scheduling ────────────────────────────────────────────

  async siteSurvey(id: string, dto: SiteSurveyDto) {
    const row = await this.load(id);
    this.expect(row, EDITABLE, 'surveyed');
    const checks: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(dto.checks ?? {})) {
      if (!(SITE_CHECKS as readonly string[]).includes(k))
        throw new BadRequestException(`Unknown site check "${k}"`);
      checks[k] = Boolean(v);
    }
    if (!Object.keys(checks).length)
      throw new BadRequestException('Record at least one site check');
    const pending = Object.entries(checks)
      .filter(([, ok]) => !ok)
      .map(([k]) => k);
    row.siteSurvey = {
      surveyedAt: new Date().toISOString(),
      surveyedBy: actor(),
      checks,
      notes: dto.notes ?? null,
      ready: pending.length === 0,
    };
    row.siteReadinessNotes = dto.notes ?? row.siteReadinessNotes;
    pushEvent(
      row,
      'site_survey',
      pending.length ? `Not ready: ${pending.join(', ')}` : 'Site ready',
    );
    return this.view(await this.repo.save(row));
  }

  async schedule(id: string, dto: ScheduleInstallationDto) {
    const row = await this.load(id);
    this.expect(row, EDITABLE, 'scheduled');
    const when = new Date(dto.scheduledDate);
    if (startOfDay(when) < startOfDay(new Date()))
      throw new BadRequestException('Pick today or a later date');
    if (!row.siteSurvey?.ready) {
      if (!dto.overrideReadiness) {
        throw new BadRequestException(
          row.siteSurvey
            ? 'The site survey found the site not ready'
            : 'Complete the site survey first',
        );
      }
      if (!dto.note?.trim())
        throw new BadRequestException('Give a reason for scheduling without a ready site');
    }
    const lead = await this.technicians.findOne({
      where: { id: dto.leadTechnicianId, isActive: true },
    });
    if (!lead) throw new BadRequestException('Lead technician not found');
    if (UNAVAILABLE.includes(lead.availabilityStatus)) {
      throw new BadRequestException(
        `${lead.technicianName} is ${lead.availabilityStatus.replace('_', ' ')}`,
      );
    }
    const crew = Array.from(new Set([lead.id, ...(dto.technicianIds ?? [])]));
    if (crew.length > 1) {
      const found = await this.technicians.find({ where: { id: In(crew), isActive: true } });
      if (found.length !== crew.length)
        throw new BadRequestException('A crew member was not found');
    }

    const dayStart = startOfDay(when);
    const dayEnd = new Date(dayStart.getTime() + 86_400_000 - 1);
    const clash = await this.repo.findOne({
      where: {
        id: Not(row.id),
        isActive: true,
        status: In(BOOKED),
        leadTechnicianId: lead.id,
        scheduledDate: Between(dayStart, dayEnd),
        scheduledTimeSlot: dto.scheduledTimeSlot,
      },
    });
    if (clash) {
      throw new BadRequestException(
        `${lead.technicianName} already leads ${clash.installationNumber} in the ${dto.scheduledTimeSlot} slot`,
      );
    }
    const visit = await this.jobs.findOne({
      where: {
        technicianId: lead.id,
        status: In(['assigned', 'dispatched', 'in_progress']),
        scheduledDate: Between(dayStart, dayEnd),
        scheduledTimeSlot: dto.scheduledTimeSlot,
      },
    });
    if (visit) {
      throw new BadRequestException(
        `${lead.technicianName} has field visit ${visit.jobNumber} in the ${dto.scheduledTimeSlot} slot`,
      );
    }

    const again = row.status === 'scheduled';
    row.scheduledDate = when;
    row.scheduledTimeSlot = dto.scheduledTimeSlot;
    row.leadTechnicianId = lead.id;
    row.leadTechnician = lead.technicianName;
    row.technicianIds = crew;
    row.assignedTeam = dto.assignedTeam ?? row.assignedTeam;
    row.status = 'scheduled';
    if (again) row.rescheduleCount += 1;
    const note = `${when.toISOString().slice(0, 10)} ${dto.scheduledTimeSlot}, lead ${lead.technicianName}${
      dto.note ? ` (${dto.note})` : ''
    }`;
    pushEvent(row, again ? 'rescheduled' : 'scheduled', note);
    return this.view(await this.repo.save(row));
  }

  // ─── On site ───────────────────────────────────────────────────────────────

  async start(id: string) {
    const row = await this.load(id);
    this.expect(row, ['scheduled'], 'started');
    row.status = 'in_progress';
    row.actualStartDate = new Date();
    row.siteArrivalTime = row.siteArrivalTime ?? new Date();
    pushEvent(row, 'started');
    return this.view(await this.repo.save(row));
  }

  async progress(id: string, dto: InstallationProgressDto) {
    const row = await this.load(id);
    this.expect(row, ['in_progress'], 'updated on site');
    this.applySteps(row, dto.stepsDone as InstallStep[]);
    if (dto.installationNotes !== undefined) row.installationNotes = dto.installationNotes;
    if (dto.hasIssues !== undefined) row.hasIssues = dto.hasIssues;
    if (dto.issueDescription !== undefined) row.issueDescription = dto.issueDescription;
    if (row.hasIssues && !row.issueDescription?.trim())
      throw new BadRequestException('Describe the issue');
    pushEvent(row, 'progress', `${row.completionPercentage}% done`);
    return this.view(await this.repo.save(row));
  }

  async complete(id: string, dto: CompleteInstallationDto) {
    const row = await this.load(id);
    this.expect(row, ['in_progress'], 'completed');
    const next = perUnit(row.equipmentItems);
    for (const s of dto.serials ?? []) {
      if (!next[s.index]) throw new BadRequestException(`No equipment line ${s.index + 1}`);
      next[s.index].serialNumber = s.serialNumber.trim();
    }
    const missingSerial = next.findIndex((i) => !i.serialNumber);
    if (missingSerial >= 0) {
      throw new BadRequestException(
        `Enter the serial number for ${next[missingSerial].productName} (unit ${missingSerial + 1})`,
      );
    }
    const seen = new Set<string>();
    for (const i of next) {
      const key = i.serialNumber!.toUpperCase();
      if (seen.has(key))
        throw new BadRequestException(`Serial number ${i.serialNumber} is entered twice`);
      seen.add(key);
    }
    const steps = row.stepsDone ?? [];
    if (!steps.includes('functional_test') || !steps.includes('safety_test')) {
      throw new BadRequestException('The functional and safety tests must pass before completion');
    }
    if (row.hasIssues) throw new BadRequestException('Resolve or clear the open site issue first');
    row.equipmentItems = next;
    row.installationReport = dto.installationReport;
    row.configurationDone = dto.configurationDone ?? row.configurationDone;
    row.testingDone = true;
    row.status = 'completed';
    row.actualEndDate = new Date();
    row.completionPercentage = 100;
    pushEvent(row, 'completed');
    return this.view(await this.repo.save(row));
  }

  async handover(id: string, dto: HandoverInstallationDto) {
    const row = await this.load(id);
    this.expect(row, ['completed'], 'handed over');
    row.customerSignature = dto.signedOffBy.trim();
    row.signoffDate = new Date();
    row.trainingProvided = dto.trainingProvided || row.trainingProvided;
    row.customerRating = dto.customerRating ?? row.customerRating;
    const notes: string[] = [];
    if (dto.registerWarranties) {
      const installed = row.actualEndDate ?? new Date();
      const date = installed.toISOString();
      const next = perUnit(row.equipmentItems);
      for (const item of next) {
        if (!item.serialNumber || item.warrantyId) continue;
        try {
          const w = await this.warranties.create({
            customerId: row.customerId ?? undefined,
            customerName: row.customerName,
            customerContact: row.customerContact ?? undefined,
            customerPhone: row.customerPhone ?? undefined,
            productName: item.productName,
            productCode: item.productCode ?? undefined,
            serialNumber: item.serialNumber,
            purchaseDate: date,
            warrantyStartDate: date,
            durationMonths: item.warrantyMonths ?? dto.defaultWarrantyMonths ?? 12,
            coverageType: 'comprehensive',
            remarks: `Registered at handover of ${row.installationNumber}`,
          });
          item.warrantyId = w.id;
          notes.push(w.warrantyNumber);
        } catch (e) {
          if (!(e instanceof BadRequestException)) throw e;
          notes.push(`${item.serialNumber}: ${e.message}`);
        }
      }
      row.equipmentItems = next;
    }
    row.status = 'handed_over';
    pushEvent(row, 'handed_over', [`Signed off by ${row.customerSignature}`, ...notes].join('; '));
    return this.view(await this.repo.save(row));
  }

  async cancel(id: string, dto: CancelInstallationDto) {
    const row = await this.load(id);
    this.expect(row, EDITABLE, 'cancelled');
    row.status = 'cancelled';
    row.cancellationReason = dto.reason;
    pushEvent(row, 'cancelled', dto.reason);
    return this.view(await this.repo.save(row));
  }

  async remove(id: string) {
    const row = await this.load(id);
    this.expect(row, ['pending', 'cancelled'], 'deleted');
    row.isActive = false;
    await this.repo.save(row);
    return { id, deleted: true };
  }

  // ─── Read ──────────────────────────────────────────────────────────────────

  /** status: comma separated; from/to filter the scheduled date. */
  async findAll(
    f: { status?: string; customerId?: string; search?: string; from?: string; to?: string } = {},
  ) {
    const qb = this.repo
      .createQueryBuilder('i')
      .where('i.isActive = true')
      .orderBy('i.scheduledDate', 'ASC', 'NULLS LAST')
      .addOrderBy('i.createdAt', 'DESC');
    if (f.status) qb.andWhere('i.status IN (:...s)', { s: f.status.split(',') });
    if (f.customerId) qb.andWhere('i.customerId = :c', { c: f.customerId });
    if (f.from) qb.andWhere('i.scheduledDate >= :from', { from: startOfDay(new Date(f.from)) });
    if (f.to)
      qb.andWhere('i.scheduledDate < :to', {
        to: new Date(startOfDay(new Date(f.to)).getTime() + 86_400_000),
      });
    if (f.search) {
      qb.andWhere(
        '(i.installationNumber ILIKE :q OR i.customerName ILIKE :q OR i.installationAddress ILIKE :q OR i.salesOrderNumber ILIKE :q)',
        { q: `%${f.search}%` },
      );
    }
    return (await qb.getMany()).map((r) => this.view(r));
  }

  async findOne(id: string) {
    return this.view(await this.load(id));
  }

  async statistics() {
    const rows = await this.repo.find({ where: { isActive: true } });
    const byStatus: Record<string, number> = {};
    for (const r of rows) byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
    const today = startOfDay(new Date());
    const weekEnd = new Date(today.getTime() + 7 * 86_400_000);
    const done = rows.filter((r) => r.actualStartDate && r.actualEndDate);
    const avgDays = done.length
      ? done.reduce(
          (s, r) => s + Math.max(0, daysBetween(r.actualStartDate!, r.actualEndDate!)),
          0,
        ) / done.length
      : 0;
    const rated = rows.filter((r) => r.customerRating);
    return {
      total: rows.length,
      byStatus,
      pending: byStatus.pending ?? 0,
      scheduled: byStatus.scheduled ?? 0,
      inProgress: byStatus.in_progress ?? 0,
      completed: (byStatus.completed ?? 0) + (byStatus.handed_over ?? 0),
      awaitingHandover: byStatus.completed ?? 0,
      thisWeek: rows.filter(
        (r) =>
          r.status === 'scheduled' &&
          r.scheduledDate &&
          r.scheduledDate >= today &&
          r.scheduledDate < weekEnd,
      ).length,
      overdue: rows.filter(
        (r) => r.status === 'scheduled' && r.scheduledDate && r.scheduledDate < today,
      ).length,
      withIssues: rows.filter((r) => r.hasIssues && r.status === 'in_progress').length,
      avgInstallDays: Math.round(avgDays * 10) / 10,
      avgRating: rated.length
        ? Math.round((rated.reduce((s, r) => s + r.customerRating!, 0) / rated.length) * 10) / 10
        : null,
    };
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────

  private applySteps(row: InstallationRecord, steps: InstallStep[]) {
    const set = INSTALL_STEPS.filter((s) => steps.includes(s));
    row.stepsDone = set;
    row.completionPercentage = Math.round((set.length / INSTALL_STEPS.length) * 100);
    row.testingDone = set.includes('functional_test') && set.includes('safety_test');
    row.trainingProvided = set.includes('customer_training');
  }

  private fields(dto: UpdateInstallationDto) {
    const out: Partial<InstallationRecord> = {};
    const text = [
      'customerContact',
      'customerPhone',
      'customerEmail',
      'city',
      'state',
      'pincode',
      'siteContactPerson',
      'siteContactPhone',
      'salesOrderNumber',
      'remarks',
    ] as const;
    for (const k of text)
      if (dto[k] !== undefined) (out as Record<string, unknown>)[k] = dto[k] || null;
    if (dto.requestedDate !== undefined)
      out.requestedDate = dto.requestedDate ? new Date(dto.requestedDate) : null;
    if (dto.estimatedDuration !== undefined) out.estimatedDuration = dto.estimatedDuration;
    return out;
  }

  private expect(row: InstallationRecord, allowed: InstallationState[], verb: string) {
    if (!allowed.includes(row.status)) {
      throw new BadRequestException(
        `${row.installationNumber} is ${row.status.replace('_', ' ')} and cannot be ${verb}`,
      );
    }
  }

  private view(r: InstallationRecord) {
    const today = startOfDay(new Date());
    return {
      ...r,
      // Once under way, equipment is shown per unit (each takes its own serial and warranty).
      equipmentItems: EDITABLE.includes(r.status)
        ? r.equipmentItems
        : perUnit(r.equipmentItems ?? []),
      overdue: r.status === 'scheduled' && !!r.scheduledDate && r.scheduledDate < today,
      siteReady: !!r.siteSurvey?.ready,
    };
  }

  private async setCustomer(row: InstallationRecord, customerId?: string, customerName?: string) {
    if (customerId) {
      const c = await this.customers.findOne({ where: { id: customerId } });
      if (!c) throw new BadRequestException('Customer not found');
      row.customerId = c.id;
      row.customerName = c.customerName;
      row.customerContact = row.customerContact ?? c.contactPerson ?? null;
      row.customerPhone = row.customerPhone ?? c.phone ?? null;
      row.customerEmail = row.customerEmail ?? c.email ?? null;
      return;
    }
    if (!customerName?.trim())
      throw new BadRequestException('Pick the customer or enter their name');
    row.customerId = null;
    row.customerName = customerName.trim();
  }

  private async load(id: string) {
    const r = await this.repo.findOne({ where: { id, isActive: true } });
    if (!r) throw new NotFoundException(`Installation ${id} not found`);
    return r;
  }
}
