import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, In, Not, Repository } from 'typeorm';
import { nextDocumentNumber } from '../../../common/numbering/document-sequence';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { CrmCustomer } from '../../crm/entities/crm-customer.entity';
import {
  AssignFieldJobDto,
  CompleteFieldJobDto,
  CreateFieldJobDto,
  RescheduleFieldJobDto,
  TechnicianDto,
  TechnicianStatusDto,
  UpdateFieldJobDto,
} from '../dto/field-service.dto';
import { FieldServiceJobRecord, FsjStatus } from '../entities/field-service-job.entity';
import { ServiceRequestRecord } from '../entities/service-request-record.entity';
import { Technician, TechAvailability } from '../entities/technician.entity';
import { ServiceRequestsService } from '../service-requests/service-requests.service';
import { ServiceContractsService } from '../service-contracts/service-contracts.service';

const actor = () => TenantContext.current()?.username ?? 'system';
const ACTIVE: FsjStatus[] = ['scheduled', 'assigned', 'dispatched', 'in_progress'];
const BOOKED: FsjStatus[] = ['assigned', 'dispatched', 'in_progress'];
const SR_WORKABLE = ['open', 'acknowledged', 'in_progress', 'on_hold'];
/** Average city driving speed used to turn route kilometres into minutes. */
const KMH = 30;
const money = (n: number) => (Math.round(n * 100) / 100).toFixed(2);

export interface LatLng {
  lat: number;
  lng: number;
}

export function parseLatLng(v: string | null | undefined): LatLng | null {
  if (!v) return null;
  const m = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(v);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

/** Great-circle distance in km. */
export function distanceKm(a: LatLng, b: LatLng): number {
  const r = (d: number) => (d * Math.PI) / 180;
  const dLat = r(b.lat - a.lat);
  const dLng = r(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Orders a day's stops: nearest next stop from the start point, keeping the
 * customer's time slot first (an earlier slot always comes before a later one,
 * the distance only decides within a slot). Stops without coordinates go last
 * within their slot. Returns each stop with the km from the previous stop.
 */
export function planRoute<
  T extends { gpsCoordinates: string | null; scheduledTimeSlot: string | null },
>(start: LatLng | null, stops: T[]): Array<{ stop: T; legKm: number | null }> {
  const slots = [...new Set(stops.map((s) => s.scheduledTimeSlot ?? '~'))].sort();
  const out: Array<{ stop: T; legKm: number | null }> = [];
  let here = start;
  for (const slot of slots) {
    const left = stops.filter((s) => (s.scheduledTimeSlot ?? '~') === slot);
    while (left.length) {
      let best = -1;
      let bestKm = Infinity;
      left.forEach((s, i) => {
        const p = parseLatLng(s.gpsCoordinates);
        if (p && here) {
          const km = distanceKm(here, p);
          if (km < bestKm) {
            bestKm = km;
            best = i;
          }
        }
      });
      if (best < 0) {
        // No coordinates to compare: keep the order they were booked in.
        const [s] = left.splice(0, 1);
        out.push({ stop: s, legKm: null });
        here = parseLatLng(s.gpsCoordinates) ?? here;
        continue;
      }
      const [s] = left.splice(best, 1);
      out.push({ stop: s, legKm: Math.round(bestKm * 10) / 10 });
      here = parseLatLng(s.gpsCoordinates);
    }
  }
  return out;
}

/**
 * Visit dates follow the server's calendar: a date-only booking ("2026-12-16")
 * is stored at local midnight of that day, and day boundaries (board, routes,
 * capacity) are local days, so a visit always falls on the day it was booked.
 * The API serves the day back as the same "YYYY-MM-DD" string (see view()).
 */
export const parseDay = (date: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00`) : new Date(date);

const dayLabel = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const dayRange = (date: string | Date) => {
  const d = typeof date === 'string' ? new Date(`${date.slice(0, 10)}T00:00:00`) : new Date(date);
  const from = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const to = new Date(from.getTime() + 86_400_000 - 1);
  return { from, to };
};

/**
 * Field service: jobs (technician visits) in field_service_jobs, technicians
 * in technicians. Jobs are dispatched to technicians with a daily capacity
 * and a slot clash check, routed for the day, and drive the linked service
 * request (assign -> start -> resolve).
 */
@Injectable()
export class FieldServiceService {
  constructor(
    @InjectRepository(FieldServiceJobRecord)
    private readonly jobs: Repository<FieldServiceJobRecord>,
    @InjectRepository(Technician) private readonly techs: Repository<Technician>,
    @InjectRepository(ServiceRequestRecord)
    private readonly requests: Repository<ServiceRequestRecord>,
    @InjectRepository(CrmCustomer) private readonly customers: Repository<CrmCustomer>,
    private readonly serviceRequests: ServiceRequestsService,
    private readonly contracts: ServiceContractsService,
  ) {}

  // ─── Jobs ──────────────────────────────────────────────────────────────────

  async createJob(dto: CreateFieldJobDto) {
    const job = this.jobs.create({
      jobType: dto.jobType ?? 'repair',
      priority: dto.priority ?? 'medium',
      scheduledDate: parseDay(dto.scheduledDate),
      scheduledTimeSlot: dto.scheduledTimeSlot ?? null,
      estimatedDuration: dto.estimatedDuration ?? 120,
      workDescription: dto.workDescription?.trim() || null,
      isBillable: dto.isBillable ?? true,
      city: dto.city ?? null,
      gpsCoordinates: dto.gpsCoordinates ?? null,
      siteContactPerson: dto.siteContactPerson ?? null,
      siteContactPhone: dto.siteContactPhone ?? null,
      productName: dto.productName ?? null,
      serialNumber: dto.serialNumber ?? null,
      status: 'scheduled',
      timeline: [],
      createdBy: actor(),
    });

    if (dto.serviceRequestId) {
      const sr = await this.requests.findOne({
        where: { id: dto.serviceRequestId, isActive: true },
      });
      if (!sr) throw new BadRequestException('Service request not found');
      if (!SR_WORKABLE.includes(sr.status)) {
        throw new BadRequestException(
          `Service request ${sr.requestNumber} is ${sr.status}; no visit can be booked`,
        );
      }
      job.serviceRequestId = sr.id;
      job.customerId = sr.customerId;
      job.customerName = sr.customerName;
      job.customerContact = sr.customerContact;
      job.customerPhone = sr.customerPhone;
      job.serviceAddress = dto.serviceAddress?.trim() || sr.serviceAddress || '';
      job.productName = job.productName ?? sr.productName;
      job.serialNumber = job.serialNumber ?? sr.serialNumber;
      job.priority = dto.priority ?? sr.priority;
      job.workDescription = job.workDescription ?? sr.issueDescription;
      job.contractId = sr.contractId;
      job.isBillable = dto.isBillable ?? sr.isBillable;
      if (!dto.jobType)
        job.jobType =
          sr.requestType === 'installation'
            ? 'installation'
            : sr.requestType === 'preventive_maintenance'
              ? 'maintenance'
              : 'repair';
    } else if (dto.customerId) {
      const c = await this.customers.findOne({ where: { id: dto.customerId } });
      if (!c) throw new BadRequestException('Customer not found');
      job.customerId = c.id;
      job.customerName = c.customerName;
      job.customerContact = c.contactPerson ?? null;
      job.customerPhone = c.phone ?? null;
      job.serviceAddress = dto.serviceAddress?.trim() || c.location || '';
    } else {
      if (!dto.customerName?.trim())
        throw new BadRequestException('Pick the service request or customer');
      job.customerName = dto.customerName.trim();
      job.serviceAddress = dto.serviceAddress?.trim() ?? '';
    }
    if (!job.serviceAddress) throw new BadRequestException('Enter the site address');
    // A customer on an active contract with visits left gets the visit under it.
    if (!job.contractId && job.customerId) {
      const cover = await this.contracts.coverage(job.customerId, dto.scheduledDate);
      if (cover.covered && cover.contract) {
        job.contractId = cover.contract.id;
        // Fully covered (labour and parts) visits are not billed; under a labour-only or
        // parts-only contract the uncovered charges still are (see completeJob).
        if (dto.isBillable === undefined && cover.covers.labor && cover.covers.parts)
          job.isBillable = false;
      }
    }

    const number = await nextDocumentNumber(this.jobs, 'jobNumber', {
      prefix: `FSJ-${new Date().getFullYear()}-`,
      width: 5,
    });
    job.jobNumber = number;
    job.jobCode = number;
    this.event(
      job,
      'created',
      null,
      'scheduled',
      job.serviceRequestId ? `For a service request` : null,
    );
    // A booking with a technician is checked before anything is saved: a technician on
    // leave, a slot clash or a full day rejects the booking without leaving a job behind.
    const tech = dto.technicianId ? await this.loadTech(dto.technicianId) : null;
    if (tech) {
      if (!tech.isActive || tech.status !== 'active')
        throw new BadRequestException(`${tech.technicianName} is not active`);
      if (tech.availabilityStatus === 'on_leave')
        throw new BadRequestException(`${tech.technicianName} is on leave`);
      await this.checkBooking(tech, job, false);
    }
    let saved = await this.jobs.save(job);
    if (tech) {
      try {
        saved = await this.assignRecord(saved, { technicianId: tech.id });
      } catch (e) {
        // Lost a race for the slot meanwhile: the booking fails as a whole.
        await this.jobs.delete({ id: saved.id });
        throw e;
      }
    }
    return this.view(saved);
  }

  async findAllJobs(
    f: {
      status?: string;
      technicianId?: string;
      customerId?: string;
      serviceRequestId?: string;
      from?: string;
      to?: string;
      search?: string;
    } = {},
  ) {
    const qb = this.jobs
      .createQueryBuilder('j')
      .where('j.isActive = true')
      .orderBy('j.scheduledDate', 'ASC');
    if (f.status)
      qb.andWhere('j.status IN (:...st)', { st: f.status.split(',').map((s) => s.trim()) });
    if (f.technicianId) qb.andWhere('j.technicianId = :t', { t: f.technicianId });
    if (f.customerId) qb.andWhere('j.customerId = :c', { c: f.customerId });
    if (f.serviceRequestId) qb.andWhere('j.serviceRequestId = :sr', { sr: f.serviceRequestId });
    if (f.from) qb.andWhere('j.scheduledDate >= :from', { from: dayRange(f.from).from });
    if (f.to) qb.andWhere('j.scheduledDate <= :to', { to: dayRange(f.to).to });
    if (f.search) {
      qb.andWhere(
        '(j.jobNumber ILIKE :q OR j.customerName ILIKE :q OR j.serviceAddress ILIKE :q OR j.technicianName ILIKE :q OR j.productName ILIKE :q)',
        { q: `%${f.search}%` },
      );
    }
    return (await qb.getMany()).map((j) => this.view(j));
  }

  async findOneJob(id: string) {
    const j = await this.load(id);
    const sr = j.serviceRequestId
      ? await this.requests.findOne({ where: { id: j.serviceRequestId } })
      : null;
    return {
      ...this.view(j),
      serviceRequest: sr
        ? {
            id: sr.id,
            requestNumber: sr.requestNumber,
            status: sr.status,
            subject: sr.problemReported,
          }
        : null,
    };
  }

  async updateJob(id: string, dto: UpdateFieldJobDto) {
    const j = await this.load(id);
    this.expect(j, ['scheduled', 'assigned', 'dispatched'], 'edit');
    const changed: string[] = [];
    for (const [k, v] of Object.entries(dto)) {
      if (v !== undefined && (j as any)[k] !== v) {
        (j as any)[k] = typeof v === 'string' ? v.trim() : v;
        changed.push(k);
      }
    }
    if (!changed.length) return this.view(j);
    this.event(j, 'updated', j.status, j.status, changed.join(', '));
    return this.view(await this.jobs.save(j));
  }

  async assignEngineer(id: string, dto: AssignFieldJobDto) {
    const j = await this.load(id);
    return this.view(await this.assignRecord(j, dto));
  }

  async unassign(id: string, note?: string) {
    const j = await this.load(id);
    this.expect(j, ['assigned', 'dispatched'], 'unassign');
    const from = j.status;
    const tech = j.technicianId
      ? await this.techs.findOne({ where: { id: j.technicianId } })
      : null;
    j.technicianId = null;
    j.technicianName = null;
    j.technicianContact = null;
    j.assignedAt = null;
    j.dispatchedAt = null;
    j.routeSequence = null;
    j.travelDistance = null;
    j.status = 'scheduled';
    this.event(j, 'unassigned', from, 'scheduled', note ?? null);
    const saved = await this.jobs.save(j);
    if (tech && from === 'dispatched') await this.refreshAvailability(tech);
    return this.view(saved);
  }

  async rescheduleJob(id: string, dto: RescheduleFieldJobDto) {
    const j = await this.load(id);
    this.expect(j, ['scheduled', 'assigned', 'dispatched'], 'reschedule');
    const before = `${dayLabel(j.scheduledDate)} ${j.scheduledTimeSlot ?? ''}`.trim();
    j.scheduledDate = parseDay(dto.scheduledDate);
    j.scheduledTimeSlot = dto.scheduledTimeSlot ?? j.scheduledTimeSlot;
    j.routeSequence = null;
    if (j.technicianId) {
      const tech = await this.techs.findOne({ where: { id: j.technicianId } });
      if (tech) await this.checkBooking(tech, j, false);
    }
    const from = j.status;
    if (j.status === 'dispatched') {
      // A dispatched visit moved to another time has to be dispatched again.
      j.status = 'assigned';
      j.dispatchedAt = null;
    }
    const after = `${dayLabel(j.scheduledDate)} ${j.scheduledTimeSlot ?? ''}`.trim();
    this.event(
      j,
      'rescheduled',
      from,
      j.status,
      `${before} -> ${after}${dto.reason ? `: ${dto.reason}` : ''}`,
    );
    return this.view(await this.jobs.save(j));
  }

  /** Send the assigned technician on the way. */
  async dispatchJob(id: string, note?: string) {
    const j = await this.load(id);
    this.expect(j, ['assigned'], 'dispatch');
    const tech = await this.loadTech(j.technicianId!);
    if (['off_duty', 'on_leave'].includes(tech.availabilityStatus)) {
      throw new BadRequestException(
        `${tech.technicianName} is ${tech.availabilityStatus.replace('_', ' ')}`,
      );
    }
    j.dispatchedAt = new Date();
    j.status = 'dispatched';
    this.event(j, 'dispatched', 'assigned', 'dispatched', note ?? null);
    const saved = await this.jobs.save(j);
    if (tech.availabilityStatus === 'available') {
      tech.availabilityStatus = 'en_route';
      await this.techs.save(tech);
    }
    return this.view(saved);
  }

  /** Technician on site: work starts, and so does the linked service request. */
  async startJob(id: string, location?: string) {
    const j = await this.load(id);
    this.expect(j, ['dispatched'], 'start');
    const now = new Date();
    j.actualStartTime = now;
    if (j.dispatchedAt)
      j.travelTime = Math.max(0, Math.round((now.getTime() - j.dispatchedAt.getTime()) / 60_000));
    j.status = 'in_progress';
    this.event(
      j,
      'started',
      'dispatched',
      'in_progress',
      location ? `Checked in at ${location}` : 'Checked in',
    );
    const saved = await this.jobs.save(j);
    const tech = await this.techs.findOne({ where: { id: j.technicianId! } });
    if (tech) {
      tech.availabilityStatus = 'on_job';
      if (location) tech.currentLocation = location;
      await this.techs.save(tech);
    }
    if (j.serviceRequestId) {
      const sr = await this.requests.findOne({ where: { id: j.serviceRequestId } });
      if (sr && ['open', 'acknowledged'].includes(sr.status)) {
        if (!sr.assignedTechnician) {
          await this.serviceRequests.assign(sr.id, {
            technician: j.technicianName!,
            technicianId: j.technicianId!,
          });
        }
        await this.serviceRequests.start(sr.id);
      } else if (sr && sr.status === 'on_hold') {
        await this.serviceRequests.resume(sr.id, `Field visit ${j.jobNumber} started`);
      }
    }
    return this.view(saved);
  }

  /** What the job's contract covers (nothing without a contract). */
  async contractCovers(contractId: string | null) {
    if (!contractId) return { labor: false, parts: false };
    const c = await this.contracts.findOne(contractId).catch(() => null);
    return c ? c.covers : { labor: false, parts: false };
  }

  /**
   * Work done: report, parts and labour are costed; the technician is freed;
   * the linked service request is resolved unless a follow-up visit is needed.
   */
  async completeJob(id: string, dto: CompleteFieldJobDto) {
    const j = await this.load(id);
    this.expect(j, ['in_progress'], 'complete');
    const now = new Date();
    const parts = dto.partsUsed ?? [];
    const partsCost = parts.reduce((s, p) => s + p.quantity * p.unitPrice, 0);
    const hours =
      dto.laborHours ??
      Math.round(((now.getTime() - (j.actualStartTime ?? now).getTime()) / 3_600_000) * 100) / 100;
    const laborCost = hours * (dto.laborRate ?? 0);
    const travel = dto.travelCost ?? 0;
    const other = dto.otherCharges ?? 0;
    j.workPerformed = dto.workPerformed.trim();
    j.partsUsed = parts.map((p) => ({ ...p, description: p.description.trim() }));
    j.partsCost = money(partsCost);
    j.laborHours = money(hours);
    j.laborCost = money(laborCost);
    j.travelCost = money(travel);
    j.otherCharges = money(other);
    j.totalCost = money(partsCost + laborCost + travel + other);
    j.customerSignature = dto.customerSignature?.trim() || null;
    j.signoffDate = dto.customerSignature ? now : null;
    j.customerRating = dto.customerRating ?? null;
    j.customerFeedback = dto.customerFeedback?.trim() || null;
    j.completionNotes = dto.completionNotes?.trim() || null;
    j.followUpRequired = !!dto.followUpRequired;
    j.actualEndTime = now;
    // Charges the contract covers are not billed; anything left (parts under a labour-only
    // contract, travel, other charges) still goes to invoicing.
    const covers = await this.contractCovers(j.contractId);
    const billable =
      (covers.labor ? 0 : laborCost) + (covers.parts ? 0 : partsCost) + travel + other;
    j.billingStatus = j.isBillable && billable > 0 ? 'to_invoice' : 'not_billable';
    // First-time fix: no follow-up needed and no earlier completed visit for the same request.
    const earlier = j.serviceRequestId
      ? await this.jobs.count({
          where: { serviceRequestId: j.serviceRequestId, status: 'completed', id: Not(j.id) },
        })
      : 0;
    j.firstTimeFix = !j.followUpRequired && earlier === 0;
    j.status = 'completed';
    this.event(
      j,
      'completed',
      'in_progress',
      'completed',
      j.followUpRequired ? 'Follow-up visit needed' : null,
    );
    const saved = await this.jobs.save(j);

    if (j.contractId) await this.contracts.useVisit(j.contractId, j.jobNumber);
    const tech = await this.techs.findOne({ where: { id: j.technicianId! } });
    if (tech) {
      tech.totalJobsCompleted += 1;
      await this.refreshTechStats(tech);
      await this.refreshAvailability(tech);
    }
    if (j.serviceRequestId && !j.followUpRequired) {
      const sr = await this.requests.findOne({ where: { id: j.serviceRequestId } });
      if (sr && ['acknowledged', 'in_progress', 'on_hold'].includes(sr.status)) {
        await this.serviceRequests.resolve(sr.id, {
          resolution: `Field visit ${j.jobNumber}: ${j.workPerformed}`,
          laborHours: hours,
          partsUsed: parts.map((p) => ({
            partNumber: p.partNumber,
            description: p.description,
            quantity: p.quantity,
          })),
        });
      }
    }
    return this.view(saved);
  }

  async cancelJob(id: string, reason: string) {
    const j = await this.load(id);
    this.expect(j, ['scheduled', 'assigned', 'dispatched'], 'cancel');
    const from = j.status;
    j.cancellationReason = reason.trim();
    j.status = 'cancelled';
    this.event(j, 'cancelled', from, 'cancelled', j.cancellationReason);
    const saved = await this.jobs.save(j);
    if (j.technicianId && from === 'dispatched') {
      const tech = await this.techs.findOne({ where: { id: j.technicianId } });
      if (tech) await this.refreshAvailability(tech);
    }
    return this.view(saved);
  }

  async addNote(id: string, note: string) {
    const j = await this.load(id);
    this.event(j, 'note', j.status, j.status, note.trim());
    return this.view(await this.jobs.save(j));
  }

  async removeJob(id: string) {
    const j = await this.load(id);
    if (j.status !== 'scheduled')
      throw new BadRequestException(
        'Only an unassigned scheduled job can be deleted; cancel it instead',
      );
    j.isActive = false;
    this.event(j, 'deleted', j.status, j.status);
    await this.jobs.save(j);
    return { deleted: true };
  }

  async getStatistics() {
    const all = await this.jobs.find({ where: { isActive: true } });
    const { from, to } = dayRange(new Date());
    const byStatus: Record<string, number> = {};
    for (const j of all) byStatus[j.status] = (byStatus[j.status] ?? 0) + 1;
    const done = all.filter((j) => j.status === 'completed');
    const ftf = done.filter((j) => j.firstTimeFix != null);
    const durations = done
      .filter((j) => j.actualStartTime && j.actualEndTime)
      .map((j) => (j.actualEndTime!.getTime() - j.actualStartTime!.getTime()) / 60_000);
    const travel = done.filter((j) => j.travelTime != null).map((j) => j.travelTime!);
    const avg = (xs: number[]) =>
      xs.length ? Math.round(xs.reduce((s, x) => s + x, 0) / xs.length) : 0;
    const rated = done.filter((j) => j.customerRating);
    return {
      total: all.length,
      byStatus,
      today: all.filter(
        (j) => j.scheduledDate >= from && j.scheduledDate <= to && j.status !== 'cancelled',
      ).length,
      unassigned: all.filter((j) => j.status === 'scheduled').length,
      inField: all.filter((j) => ['dispatched', 'in_progress'].includes(j.status)).length,
      overdue: all.filter((j) => ACTIVE.includes(j.status) && j.scheduledDate < from).length,
      completed: done.length,
      firstTimeFixRate: ftf.length
        ? Math.round((ftf.filter((j) => j.firstTimeFix).length / ftf.length) * 1000) / 10
        : null,
      averageJobMinutes: avg(durations),
      averageTravelMinutes: avg(travel),
      averageRating: rated.length
        ? Math.round((rated.reduce((s, j) => s + j.customerRating!, 0) / rated.length) * 10) / 10
        : null,
      toInvoice: done.filter((j) => j.billingStatus === 'to_invoice').length,
      revenueToInvoice: money(
        done
          .filter((j) => j.billingStatus === 'to_invoice')
          .reduce((s, j) => s + Number(j.totalCost ?? 0), 0),
      ),
    };
  }

  // ─── Dispatch board and routing ────────────────────────────────────────────

  /**
   * The day at a glance: jobs nobody has, each technician's booked jobs and
   * load, and for every unassigned job the best technicians to send (free,
   * skill and area match, nearest, least loaded).
   */
  async dispatchBoard(date: string) {
    const { from, to } = dayRange(date);
    const day = await this.jobs.find({
      where: { isActive: true, scheduledDate: Between(from, to), status: In(ACTIVE) },
      order: { scheduledTimeSlot: 'ASC', routeSequence: 'ASC' },
    });
    const techs = await this.techs.find({
      where: { isActive: true, status: 'active' },
      order: { technicianName: 'ASC' },
    });
    const loadOf = (t: Technician) => day.filter((j) => j.technicianId === t.id).length;
    const unassigned = day.filter((j) => j.status === 'scheduled');
    return {
      date: from.toISOString().slice(0, 10),
      unassigned: unassigned.map((j) => ({
        ...this.view(j),
        suggestions: this.suggest(j, techs, loadOf).slice(0, 3),
      })),
      technicians: techs.map((t) => {
        const mine = day.filter((j) => j.technicianId === t.id).map((j) => this.view(j));
        return {
          ...this.techView(t),
          load: mine.length,
          capacityLeft: Math.max(0, t.maxJobsPerDay - mine.length),
          jobs: mine,
        };
      }),
    };
  }

  /** Recommended technicians for one job, best first, with why. */
  async suggestTechnicians(id: string) {
    const j = await this.load(id);
    const { from, to } = dayRange(j.scheduledDate);
    const day = await this.jobs.find({
      where: { isActive: true, scheduledDate: Between(from, to), status: In(BOOKED) },
    });
    const techs = await this.techs.find({ where: { isActive: true, status: 'active' } });
    return this.suggest(
      j,
      techs,
      (t) => day.filter((x) => x.technicianId === t.id && x.id !== j.id).length,
    );
  }

  /** A technician's route for the day (as saved, or planned now when not yet optimised). */
  async route(technicianId: string, date: string) {
    const tech = await this.loadTech(technicianId);
    const stops = await this.dayJobs(tech.id, date);
    const saved = stops.length > 0 && stops.every((s) => s.routeSequence != null);
    const ordered = saved
      ? [...stops]
          .sort((a, b) => a.routeSequence! - b.routeSequence!)
          .map((s) => ({
            stop: s,
            legKm: s.travelDistance != null ? Number(s.travelDistance) : null,
          }))
      : planRoute(this.startOf(tech), stops);
    return this.routeView(tech, date, ordered, saved);
  }

  /** Plan the technician's day (nearest next stop within each time slot) and save the order. */
  async optimizeRoute(technicianId: string, date: string) {
    const tech = await this.loadTech(technicianId);
    const stops = await this.dayJobs(tech.id, date);
    if (!stops.length) throw new BadRequestException(`${tech.technicianName} has no jobs that day`);
    const ordered = planRoute(this.startOf(tech), stops);
    let seq = 1;
    for (const { stop, legKm } of ordered) {
      stop.routeSequence = seq++;
      stop.travelDistance = legKm != null ? money(legKm) : null;
    }
    await this.jobs.save(ordered.map((o) => o.stop));
    return this.routeView(tech, date, ordered, true);
  }

  // ─── Technicians ───────────────────────────────────────────────────────────

  async listTechnicians(includeInactive = false) {
    const rows = await this.techs.find({
      where: includeInactive ? {} : { isActive: true },
      order: { technicianName: 'ASC' },
    });
    return rows.map((t) => this.techView(t));
  }

  async createTechnician(dto: TechnicianDto) {
    const technicianCode = await nextDocumentNumber(this.techs, 'technicianCode', {
      prefix: 'TECH-',
      width: 4,
    });
    const t = this.techs.create({
      ...this.techFields(dto),
      technicianCode,
      availabilityStatus: 'available',
    });
    return this.techView(await this.techs.save(t));
  }

  async updateTechnician(id: string, dto: TechnicianDto) {
    const t = await this.loadTech(id);
    Object.assign(t, this.techFields(dto));
    return this.techView(await this.techs.save(t));
  }

  async setTechnicianStatus(id: string, dto: TechnicianStatusDto) {
    const t = await this.loadTech(id);
    const status = dto.availabilityStatus as TechAvailability;
    if (['off_duty', 'on_leave'].includes(status)) {
      const busy = await this.jobs.count({
        where: { technicianId: t.id, status: In(['dispatched', 'in_progress']) },
      });
      if (busy)
        throw new BadRequestException(
          `${t.technicianName} has ${busy} job(s) in the field; finish or reassign them first`,
        );
    }
    t.availabilityStatus = status;
    t.isAvailable = status === 'available';
    if (dto.currentLocation) t.currentLocation = dto.currentLocation;
    return this.techView(await this.techs.save(t));
  }

  async deactivateTechnician(id: string) {
    const t = await this.loadTech(id);
    const open = await this.jobs.count({
      where: { technicianId: t.id, status: In(BOOKED), isActive: true },
    });
    if (open)
      throw new BadRequestException(
        `${t.technicianName} still has ${open} open job(s); reassign them first`,
      );
    t.isActive = false;
    t.status = 'inactive';
    await this.techs.save(t);
    return { deactivated: true };
  }

  async technicianPerformance(id: string) {
    const t = await this.loadTech(id);
    const done = await this.jobs.find({
      where: { technicianId: t.id, status: 'completed', isActive: true },
    });
    const open = await this.jobs.count({
      where: { technicianId: t.id, status: In(BOOKED), isActive: true },
    });
    const mins = done
      .filter((j) => j.actualStartTime && j.actualEndTime)
      .map((j) => (j.actualEndTime!.getTime() - j.actualStartTime!.getTime()) / 60_000);
    const rated = done.filter((j) => j.customerRating);
    return {
      technician: this.techView(t),
      completed: done.length,
      openJobs: open,
      firstTimeFixRate: t.firstTimeFixRate != null ? Number(t.firstTimeFixRate) : null,
      averageRating: t.averageRating != null ? Number(t.averageRating) : null,
      averageJobMinutes: mins.length
        ? Math.round(mins.reduce((s, x) => s + x, 0) / mins.length)
        : 0,
      ratedJobs: rated.length,
      hoursWorked: Math.round(done.reduce((s, j) => s + Number(j.laborHours ?? 0), 0) * 10) / 10,
      recent: done
        .sort((a, b) => (b.actualEndTime?.getTime() ?? 0) - (a.actualEndTime?.getTime() ?? 0))
        .slice(0, 10)
        .map((j) => this.view(j)),
    };
  }

  // ─── internals ─────────────────────────────────────────────────────────────

  private async assignRecord(j: FieldServiceJobRecord, dto: AssignFieldJobDto) {
    this.expect(j, ['scheduled', 'assigned'], 'assign');
    const tech = await this.loadTech(dto.technicianId);
    if (!tech.isActive || tech.status !== 'active')
      throw new BadRequestException(`${tech.technicianName} is not active`);
    if (tech.availabilityStatus === 'on_leave')
      throw new BadRequestException(`${tech.technicianName} is on leave`);
    await this.checkBooking(tech, j, !!dto.overrideCapacity);
    const from = j.status;
    const prev = j.technicianName;
    j.technicianId = tech.id;
    j.technicianName = tech.technicianName;
    j.technicianContact = tech.phone;
    j.assignedAt = new Date();
    j.routeSequence = null;
    j.status = 'assigned';
    this.event(
      j,
      prev ? 'reassigned' : 'assigned',
      from,
      'assigned',
      prev ? `${prev} -> ${tech.technicianName}` : tech.technicianName,
    );
    const saved = await this.jobs.save(j);
    if (j.serviceRequestId) {
      const sr = await this.requests.findOne({ where: { id: j.serviceRequestId } });
      if (sr && SR_WORKABLE.includes(sr.status) && sr.assignedTechnicianId !== tech.id) {
        await this.serviceRequests.assign(sr.id, {
          technician: tech.technicianName,
          technicianId: tech.id,
          scheduledDate: j.scheduledDate.toISOString(),
        });
      }
    }
    return saved;
  }

  /** Same slot already booked, or the day is full. */
  private async checkBooking(tech: Technician, j: FieldServiceJobRecord, override: boolean) {
    const { from, to } = dayRange(j.scheduledDate);
    const day = await this.jobs.find({
      where: {
        technicianId: tech.id,
        isActive: true,
        status: In(BOOKED),
        scheduledDate: Between(from, to),
      },
    });
    const others = day.filter((x) => x.id !== j.id);
    const clash = j.scheduledTimeSlot
      ? others.find((x) => x.scheduledTimeSlot === j.scheduledTimeSlot)
      : undefined;
    if (clash) {
      throw new BadRequestException(
        `${tech.technicianName} already has ${clash.jobNumber} in the ${j.scheduledTimeSlot} slot that day`,
      );
    }
    if (others.length >= tech.maxJobsPerDay && !override) {
      throw new BadRequestException(
        `${tech.technicianName} already has ${others.length} job(s) that day (limit ${tech.maxJobsPerDay})`,
      );
    }
  }

  private suggest(
    j: FieldServiceJobRecord,
    techs: Technician[],
    loadOf: (t: Technician) => number,
  ) {
    const site = parseLatLng(j.gpsCoordinates);
    const words = [j.jobType, j.productName ?? ''].map((s) => s.toLowerCase()).filter(Boolean);
    return techs
      .filter((t) => !['off_duty', 'on_leave'].includes(t.availabilityStatus))
      .map((t) => {
        const load = loadOf(t);
        const reasons: string[] = [];
        let score = 0;
        const skills = [...(t.skills ?? []), ...(t.productExpertise ?? [])].map((s) =>
          s.toLowerCase(),
        );
        if (skills.some((s) => words.some((w) => w.includes(s) || s.includes(w)))) {
          score += 40;
          reasons.push('skill match');
        }
        if (
          j.city &&
          (t.serviceAreas ?? []).some((a) => a.toLowerCase() === j.city!.toLowerCase())
        ) {
          score += 25;
          reasons.push(`covers ${j.city}`);
        }
        const start = this.startOf(t);
        const km = site && start ? Math.round(distanceKm(start, site) * 10) / 10 : null;
        if (km != null) {
          score += Math.max(0, 25 - km / 2);
          reasons.push(`${km} km away`);
        }
        score += Math.max(0, (t.maxJobsPerDay - load) * 3);
        reasons.push(`${load}/${t.maxJobsPerDay} booked`);
        return {
          technicianId: t.id,
          technicianName: t.technicianName,
          availabilityStatus: t.availabilityStatus,
          load,
          distanceKm: km,
          full: load >= t.maxJobsPerDay,
          score: Math.round(score),
          reasons,
        };
      })
      .sort((a, b) => Number(a.full) - Number(b.full) || b.score - a.score);
  }

  private async dayJobs(technicianId: string, date: string) {
    const { from, to } = dayRange(date);
    return this.jobs.find({
      where: { technicianId, isActive: true, status: In(BOOKED), scheduledDate: Between(from, to) },
      order: { scheduledTimeSlot: 'ASC', createdAt: 'ASC' },
    });
  }

  private routeView(
    tech: Technician,
    date: string,
    ordered: Array<{ stop: FieldServiceJobRecord; legKm: number | null }>,
    saved: boolean,
  ) {
    const totalKm = Math.round(ordered.reduce((s, o) => s + (o.legKm ?? 0), 0) * 10) / 10;
    const workMin = ordered.reduce((s, o) => s + (o.stop.estimatedDuration ?? 0), 0);
    return {
      technician: this.techView(tech),
      date: date.slice(0, 10),
      optimised: saved,
      start: tech.currentLocation ?? tech.baseLocation,
      totalKm,
      travelMinutes: Math.round((totalKm / KMH) * 60),
      workMinutes: workMin,
      missingCoordinates: ordered.filter((o) => !parseLatLng(o.stop.gpsCoordinates)).length,
      stops: ordered.map((o, i) => ({
        sequence: i + 1,
        legKm: o.legKm,
        legMinutes: o.legKm != null ? Math.round((o.legKm / KMH) * 60) : null,
        job: this.view(o.stop),
      })),
    };
  }

  private startOf(t: Technician) {
    return parseLatLng(t.currentLocation) ?? parseLatLng(t.baseLocation);
  }

  private techFields(dto: TechnicianDto): Partial<Technician> {
    return {
      technicianName: dto.technicianName.trim(),
      phone: dto.phone.trim(),
      email: dto.email ?? null,
      employeeId: dto.employeeId ?? null,
      skills: dto.skills ?? [],
      productExpertise: dto.productExpertise ?? [],
      certifications: dto.certifications ?? [],
      serviceAreas: dto.serviceAreas ?? [],
      baseLocation: dto.baseLocation ?? null,
      experienceYears: dto.experienceYears ?? null,
      vehicleNumber: dto.vehicleNumber ?? null,
      maxJobsPerDay: dto.maxJobsPerDay ?? 4,
    };
  }

  /** Back to available when nothing is in the field any more. */
  private async refreshAvailability(t: Technician) {
    if (['off_duty', 'on_leave'].includes(t.availabilityStatus)) return;
    const inField = await this.jobs.find({
      where: { technicianId: t.id, status: In(['dispatched', 'in_progress']), isActive: true },
    });
    t.availabilityStatus = inField.some((j) => j.status === 'in_progress')
      ? 'on_job'
      : inField.length
        ? 'en_route'
        : 'available';
    t.isAvailable = t.availabilityStatus === 'available';
    await this.techs.save(t);
  }

  private async refreshTechStats(t: Technician) {
    const done = await this.jobs.find({
      where: { technicianId: t.id, status: 'completed', isActive: true },
    });
    const ftf = done.filter((j) => j.firstTimeFix != null);
    const rated = done.filter((j) => j.customerRating);
    t.firstTimeFixRate = ftf.length
      ? money((ftf.filter((j) => j.firstTimeFix).length / ftf.length) * 100)
      : null;
    t.averageRating = rated.length
      ? money(rated.reduce((s, j) => s + j.customerRating!, 0) / rated.length)
      : null;
  }

  private techView(t: Technician) {
    return {
      ...t,
      averageRating: t.averageRating != null ? Number(t.averageRating) : null,
      firstTimeFixRate: t.firstTimeFixRate != null ? Number(t.firstTimeFixRate) : null,
    };
  }

  private async load(id: string) {
    const j = await this.jobs.findOne({ where: { id, isActive: true } });
    if (!j) throw new NotFoundException(`Field service job ${id} not found`);
    return j;
  }

  private async loadTech(id: string) {
    const t = await this.techs.findOne({ where: { id } });
    if (!t) throw new NotFoundException('Technician not found');
    return t;
  }

  private expect(j: FieldServiceJobRecord, allowed: FsjStatus[], verb: string) {
    if (!allowed.includes(j.status)) {
      throw new BadRequestException(`Cannot ${verb} a job that is ${j.status.replace('_', ' ')}`);
    }
  }

  private event(
    j: FieldServiceJobRecord,
    action: string,
    from: string | null,
    to: string | null,
    note?: string | null,
  ) {
    j.timeline = [
      ...(j.timeline ?? []),
      { at: new Date().toISOString(), by: actor(), action, from, to, note: note ?? null },
    ];
  }

  view(j: FieldServiceJobRecord) {
    const start = dayRange(new Date()).from;
    const actualMinutes =
      j.actualStartTime && j.actualEndTime
        ? Math.round(
            (new Date(j.actualEndTime).getTime() - new Date(j.actualStartTime).getTime()) / 60_000,
          )
        : null;
    return {
      ...j,
      // Served as the booked calendar day ("YYYY-MM-DD"), not an instant: local midnight
      // serialized as UTC lands on the previous day on servers east of UTC.
      scheduledDate: j.scheduledDate ? dayLabel(new Date(j.scheduledDate)) : j.scheduledDate,
      actualMinutes,
      isOverdue: ACTIVE.includes(j.status) && new Date(j.scheduledDate) < start,
    };
  }
}
