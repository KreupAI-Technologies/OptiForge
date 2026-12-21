import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, In, MoreThanOrEqual, Repository } from 'typeorm';
import { Technician } from '../entities/technician.entity';
import { FieldServiceJobRecord } from '../entities/field-service-job.entity';
import { ServiceRequestRecord } from '../entities/service-request-record.entity';
import { ServiceContractRecord } from '../entities/service-contract-record.entity';
import { ServiceFeedback } from '../entities/service-feedback.entity';

const DAY = 24 * 60 * 60 * 1000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const avg = (xs: number[]): number | null =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
const round = (v: number | null, dp = 1): number | null =>
  v === null ? null : Number(v.toFixed(dp));
const pct = (part: number, whole: number): number | null =>
  whole ? round((part / whole) * 100, 1) : null;
const minutesBetween = (a: Date | null, b: Date | null): number | null =>
  a && b && b.getTime() >= a.getTime() ? (b.getTime() - a.getTime()) / 60000 : null;

/** First day of the month `back` months before the current one (0 = this month). */
function monthStart(back: number, now = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth() - back, 1);
}
function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Map a technician's record status / availability onto the analytics page's three states. */
function technicianState(t: Technician): 'active' | 'inactive' | 'on-leave' {
  if (!t.isActive || t.status === 'inactive' || t.status === 'terminated') return 'inactive';
  if (t.availabilityStatus === 'on_leave') return 'on-leave';
  return 'active';
}

/**
 * After-sales analytics computed from the live records: technicians and their
 * field-service jobs, service requests (SLA), service contracts (renewals) and
 * customer feedback (NPS / CSAT). Everything is scoped to the caller's company
 * by the tenant filter on each repository.
 */
@Injectable()
export class ServiceAnalyticsService {
  constructor(
    @InjectRepository(Technician) private readonly technicians: Repository<Technician>,
    @InjectRepository(FieldServiceJobRecord)
    private readonly jobs: Repository<FieldServiceJobRecord>,
    @InjectRepository(ServiceRequestRecord)
    private readonly requests: Repository<ServiceRequestRecord>,
    @InjectRepository(ServiceContractRecord)
    private readonly contracts: Repository<ServiceContractRecord>,
    @InjectRepository(ServiceFeedback) private readonly feedback: Repository<ServiceFeedback>,
  ) {}

  /** Technician scorecards: completed jobs, first-time fixes, resolution time, rating, SLA compliance. */
  async getTechnicians(from?: Date, to?: Date) {
    const range = from || to ? { createdAt: Between(from ?? new Date(0), to ?? new Date()) } : {};
    const [techs, jobs, requests] = await Promise.all([
      this.technicians.find({ order: { technicianName: 'ASC' } }),
      this.jobs.find({
        where: { isActive: true, ...range },
        select: [
          'id',
          'technicianId',
          'status',
          'firstTimeFix',
          'actualStartTime',
          'actualEndTime',
          'customerRating',
        ],
      }),
      this.requests.find({
        where: { status: In(['resolved', 'closed']), ...range },
        select: ['id', 'assignedTechnicianId', 'slaBreached', 'responseBreached'],
      }),
    ]);
    return techs.map((t) => {
      const mine = jobs.filter((j) => j.technicianId === t.id && j.status !== 'cancelled');
      const done = mine.filter((j) => j.status === 'completed');
      const ratings = done
        .map((j) => j.customerRating)
        .filter((r): r is number => r !== null && r !== undefined);
      const durations = done
        .map((j) => minutesBetween(j.actualStartTime, j.actualEndTime))
        .filter((m): m is number => m !== null);
      const srs = requests.filter((r) => r.assignedTechnicianId === t.id);
      const rating =
        avg(ratings.map(Number)) ?? (t.averageRating !== null ? num(t.averageRating) : null);
      return {
        id: t.id,
        code: t.technicianCode,
        name: t.technicianName,
        employeeId: t.employeeId ?? t.technicianCode,
        region: t.baseLocation ?? t.serviceAreas?.[0] ?? '',
        experience: t.experienceYears ?? 0,
        rating: round(rating, 2) ?? 0,
        totalServices: done.length,
        assignedJobs: mine.length,
        ftfCount: done.filter((j) => j.firstTimeFix === true).length,
        avgResolutionTime: Math.round(avg(durations) ?? 0),
        completionRate: pct(done.length, mine.length) ?? 0,
        slaCompliance: pct(srs.filter((r) => !r.slaBreached).length, srs.length),
        resolvedRequests: srs.length,
        specializations: [...(t.skills ?? []), ...(t.productExpertise ?? [])],
        certifications: t.certifications ?? [],
        joiningDate: t.joiningDate ? new Date(t.joiningDate).toISOString().slice(0, 10) : '',
        status: technicianState(t),
      };
    });
  }

  /** One row per completed field-service job, with whether it was fixed on the first visit. */
  async getFtfRecords(from?: Date, to?: Date) {
    const where: Record<string, unknown> = { status: 'completed', isActive: true };
    if (from || to) where.actualEndTime = Between(from ?? new Date(0), to ?? new Date());
    const jobs = await this.jobs.find({ where, order: { actualEndTime: 'DESC' }, take: 2000 });
    const srIds = [...new Set(jobs.map((j) => j.serviceRequestId).filter((x): x is string => !!x))];
    const srs = srIds.length
      ? await this.requests.find({
          where: { id: In(srIds) },
          select: ['id', 'requestNumber', 'issueCategory', 'issueDescription'],
        })
      : [];
    const byId = new Map(srs.map((s) => [s.id, s]));
    return jobs.map((j) => {
      const sr = j.serviceRequestId ? byId.get(j.serviceRequestId) : undefined;
      const date = j.actualEndTime ?? j.scheduledDate;
      return {
        id: j.id,
        serviceId: sr?.requestNumber ?? j.jobNumber,
        jobNumber: j.jobNumber,
        customerName: j.customerName,
        equipment: j.productName ?? '',
        issueType: sr?.issueCategory ?? j.jobType,
        issueDescription: j.workDescription ?? sr?.issueDescription ?? '',
        serviceDate: date ? new Date(date).toISOString().slice(0, 10) : '',
        technician: j.technicianName ?? '',
        region: j.city ?? j.state ?? '',
        ftfStatus: j.firstTimeFix === true,
        resolutionTime: Math.round(minutesBetween(j.actualStartTime, j.actualEndTime) ?? 0),
        serviceCategory: j.jobType,
        partsUsed: (j.partsUsed ?? []).map((p) =>
          p.quantity > 1 ? `${p.description} x${p.quantity}` : p.description,
        ),
      };
    });
  }

  /**
   * The after-sales analytics dashboard over the last `months` calendar months
   * (this month included): SLA compliance and response / resolution times per
   * month, the contract renewal pipeline, field jobs by type, NPS / CSAT per
   * month and the engineer leaderboard.
   */
  async getDashboard(monthsBack = 6) {
    const months = Math.min(Math.max(Math.trunc(monthsBack) || 6, 1), 24);
    const now = new Date();
    const from = monthStart(months - 1, now);
    const buckets = Array.from({ length: months }, (_, i) => {
      const d = monthStart(months - 1 - i, now);
      return {
        key: monthKey(d),
        month: `${MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`,
      };
    });

    const [requests, jobs, contracts, feedback, engineers] = await Promise.all([
      this.requests.find({
        where: { requestDate: MoreThanOrEqual(from), isActive: true },
        select: [
          'id',
          'requestDate',
          'status',
          'responseBreached',
          'slaBreached',
          'acknowledgedAt',
          'completedAt',
          'closedAt',
          'customerRating',
        ],
      }),
      this.jobs.find({
        where: { scheduledDate: MoreThanOrEqual(from), isActive: true },
        select: ['id', 'jobType', 'status', 'totalCost'],
      }),
      this.contracts.find({
        where: { isActive: true },
        select: [
          'id',
          'status',
          'startDate',
          'endDate',
          'totalAmount',
          'renewedFromId',
          'renewedToId',
        ],
      }),
      this.feedback.find({
        where: { feedbackType: In(['nps', 'rating']), createdAt: MoreThanOrEqual(from) },
        select: ['id', 'feedbackType', 'score', 'createdAt'],
      }),
      this.getTechnicians(from, now),
    ]);

    const sla = buckets.map(({ key, month }) => {
      const rows = requests.filter((r) => monthKey(new Date(r.requestDate)) === key);
      const resolved = rows.filter((r) => r.status === 'resolved' || r.status === 'closed');
      const responseHours = rows
        .map((r) => minutesBetween(new Date(r.requestDate), r.acknowledgedAt))
        .filter((m): m is number => m !== null)
        .map((m) => m / 60);
      const resolutionHours = resolved
        .map((r) => minutesBetween(new Date(r.requestDate), r.completedAt ?? r.closedAt))
        .filter((m): m is number => m !== null)
        .map((m) => m / 60);
      return {
        month,
        requests: rows.length,
        responseTimeSLA: pct(rows.filter((r) => !r.responseBreached).length, rows.length),
        resolutionTimeSLA: pct(resolved.filter((r) => !r.slaBreached).length, resolved.length),
        avgResponseTime: round(avg(responseHours)),
        avgResolutionTime: round(avg(resolutionHours)),
      };
    });

    const soon = new Date(now.getTime() + 60 * DAY);
    const renewals = [
      {
        status: 'Expiring Soon',
        rows: contracts.filter(
          (c) =>
            c.status === 'active' &&
            !c.renewedToId &&
            new Date(c.endDate) >= now &&
            new Date(c.endDate) <= soon,
        ),
      },
      {
        status: 'Renewal In Progress',
        rows: contracts.filter((c) => c.status === 'draft' && !!c.renewedFromId),
      },
      {
        status: 'Renewed',
        rows: contracts.filter(
          (c) => (c.status === 'renewed' || !!c.renewedToId) && new Date(c.endDate) >= from,
        ),
      },
      {
        status: 'Not Renewed',
        rows: contracts.filter(
          (c) =>
            !c.renewedToId &&
            c.status !== 'renewed' &&
            c.status !== 'draft' &&
            new Date(c.endDate) < now &&
            new Date(c.endDate) >= from,
        ),
      },
    ].map(({ status, rows }) => ({
      status,
      count: rows.length,
      value: rows.reduce((s, c) => s + num(c.totalAmount), 0),
    }));

    const liveJobs = jobs.filter((j) => j.status !== 'cancelled');
    const typeMap = new Map<string, { count: number; revenue: number }>();
    for (const j of liveJobs) {
      const t = typeMap.get(j.jobType) ?? { count: 0, revenue: 0 };
      t.count += 1;
      t.revenue += num(j.totalCost);
      typeMap.set(j.jobType, t);
    }
    const serviceTypes = [...typeMap.entries()]
      .map(([type, v]) => ({
        type: type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        count: v.count,
        percentage: pct(v.count, liveJobs.length) ?? 0,
        revenue: v.revenue,
      }))
      .sort((a, b) => b.count - a.count);

    const satisfaction = buckets.map(({ key, month }) => {
      const nps = feedback.filter(
        (f) => f.feedbackType === 'nps' && monthKey(new Date(f.createdAt)) === key,
      );
      const ratingScores = [
        ...feedback
          .filter((f) => f.feedbackType === 'rating' && monthKey(new Date(f.createdAt)) === key)
          .map((f) => num(f.score)),
        ...requests
          .filter(
            (r) =>
              r.customerRating !== null && r.closedAt && monthKey(new Date(r.closedAt)) === key,
          )
          .map((r) => num(r.customerRating)),
      ];
      const closed = requests.filter(
        (r) => r.closedAt && monthKey(new Date(r.closedAt)) === key,
      ).length;
      const promoters = nps.filter((f) => num(f.score) >= 9).length;
      const detractors = nps.filter((f) => num(f.score) <= 6).length;
      return {
        month,
        npsResponses: nps.length,
        npsScore: nps.length ? Math.round(((promoters - detractors) / nps.length) * 100) : null,
        csatResponses: ratingScores.length,
        csatScore: round(avg(ratingScores), 2),
        responseRate: closed ? Math.min(100, pct(ratingScores.length, closed) ?? 0) : null,
      };
    });

    const engineerRows = engineers
      .filter((e) => e.assignedJobs > 0 || e.resolvedRequests > 0)
      .map((e) => ({
        engineerId: e.code,
        engineerName: e.name,
        completedJobs: e.totalServices,
        avgResolutionTime: round(e.avgResolutionTime / 60) ?? 0,
        customerRating: e.rating,
        slaCompliance: e.slaCompliance,
      }))
      .sort((a, b) => b.completedJobs - a.completedJobs);

    return {
      months,
      from: from.toISOString(),
      to: now.toISOString(),
      slaPerformance: sla,
      contractRenewals: renewals,
      serviceTypes,
      satisfaction,
      engineers: engineerRows,
    };
  }
}
