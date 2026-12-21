import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SafetyCorrectiveAction, SafetyIncident } from '../entities/safety-incident.entity';
import { nextDocumentNumber } from '../../../common/numbering';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { Attendance } from '../entities/attendance.entity';
import {
  attendanceHoursByMonth,
  isLostTime,
  isNearMiss,
  isRecordable,
  oshaRate,
} from './safety-kpi';

const actor = () => TenantContext.current()?.username ?? 'system';
const today = () => new Date().toISOString().slice(0, 10);

/** Incident lifecycle: reported -> investigating -> action-pending -> closed. */
export const INCIDENT_STATUSES = ['reported', 'investigating', 'action-pending', 'closed'] as const;

@Injectable()
export class SafetyIncidentService {
  constructor(
    @InjectRepository(SafetyIncident)
    private readonly repo: Repository<SafetyIncident>,
    @InjectRepository(Attendance)
    private readonly attendanceRepo: Repository<Attendance>,
  ) {}

  async findAll(companyId: string, status?: string, type?: string): Promise<SafetyIncident[]> {
    const qb = this.repo
      .createQueryBuilder('i')
      .where('i.companyId = :companyId', { companyId })
      .orderBy('i.createdAt', 'DESC');
    if (status) qb.andWhere('i.status IN (:...status)', { status: status.split(',') });
    if (type) qb.andWhere('i.type = :type', { type });
    return qb.getMany();
  }

  /** Report an incident or near miss; it gets a number and waits for an investigator. */
  async report(data: {
    companyId: string;
    incidentDate: string;
    incidentTime?: string;
    location: string;
    department?: string;
    severity: string;
    type: string;
    description: string;
    employeeInvolved?: string;
    witnessCount?: number;
    medicalAttention?: boolean;
    daysLost?: number;
    immediateAction?: string;
  }): Promise<SafetyIncident> {
    if (data.incidentDate > today())
      throw new BadRequestException('The incident date cannot be in the future');
    const year = new Date().getFullYear();
    const incidentNumber = await nextDocumentNumber(this.repo, 'incidentNumber', {
      format: (n) => `INC-${year}-${String(n).padStart(4, '0')}`,
    });
    return this.repo.save(
      this.repo.create({
        ...data,
        incidentNumber,
        reportedDate: today(),
        reportedBy: actor(),
        status: 'reported',
        correctiveActions: [],
      }),
    );
  }

  async startInvestigation(id: string, investigator: string): Promise<SafetyIncident> {
    const i = await this.findOne(id);
    if (i.status !== 'reported')
      throw new BadRequestException(`Incident is ${i.status}, not awaiting investigation`);
    if (!investigator?.trim()) throw new BadRequestException('Name the investigator');
    i.investigator = investigator.trim();
    i.status = 'investigating';
    i.investigationStartedAt = new Date();
    return this.repo.save(i);
  }

  /** Root cause and the corrective / preventive actions (CAPA) that follow from it. */
  async recordFindings(
    id: string,
    body: {
      rootCause: string;
      daysLost?: number;
      actions: Array<{
        action: string;
        owner: string;
        dueDate: string;
        kind?: 'corrective' | 'preventive';
      }>;
    },
  ): Promise<SafetyIncident> {
    const i = await this.findOne(id);
    if (!['investigating', 'action-pending'].includes(i.status)) {
      throw new BadRequestException('Findings are recorded during the investigation');
    }
    if (!body.rootCause?.trim()) throw new BadRequestException('Record the root cause');
    const actions = (body.actions ?? []).filter((a) => a.action?.trim());
    if (!actions.length) throw new BadRequestException('Add at least one corrective action');
    // New actions are appended: existing ones, done or still open, are kept so
    // adding an action never erases an outstanding safety obligation.
    const kept = i.correctiveActions ?? [];
    i.rootCause = body.rootCause.trim();
    if (body.daysLost !== undefined) i.daysLost = body.daysLost;
    i.correctiveActions = [
      ...kept,
      ...actions.map(
        (a): SafetyCorrectiveAction => ({
          action: a.action.trim(),
          owner: a.owner?.trim() || i.investigator || actor(),
          dueDate: a.dueDate,
          kind: a.kind ?? 'corrective',
          done: false,
        }),
      ),
    ];
    i.status = 'action-pending';
    return this.repo.save(i);
  }

  async completeAction(id: string, index: number, note?: string): Promise<SafetyIncident> {
    const i = await this.findOne(id);
    if (i.status !== 'action-pending')
      throw new BadRequestException('No actions are open on this incident');
    const actions = [...(i.correctiveActions ?? [])];
    const a = actions[index];
    if (!a) throw new NotFoundException('No such action');
    if (a.done) throw new BadRequestException('That action is already done');
    actions[index] = {
      ...a,
      done: true,
      doneAt: new Date().toISOString(),
      doneBy: actor(),
      note: note?.trim() || null,
    };
    i.correctiveActions = actions;
    return this.repo.save(i);
  }

  /** Close once every corrective action is done; not by whoever reported it. */
  async close(id: string): Promise<SafetyIncident> {
    const i = await this.findOne(id);
    if (i.status !== 'action-pending')
      throw new BadRequestException('Only an incident with its actions recorded can be closed');
    const open = (i.correctiveActions ?? []).filter((a) => !a.done);
    if (open.length)
      throw new BadRequestException(`${open.length} corrective action(s) are still open`);
    if (i.reportedBy && i.reportedBy === actor() && process.env.ALLOW_SELF_APPROVAL !== 'true') {
      throw new BadRequestException('The person who reported an incident cannot close it');
    }
    i.status = 'closed';
    i.closedAt = new Date();
    i.closedBy = actor();
    return this.repo.save(i);
  }

  async findOne(id: string): Promise<SafetyIncident> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) throw new NotFoundException(`Safety incident ${id} not found`);
    return entity;
  }

  /**
   * Time-series safety analytics computed from the flat incident rows.
   * Groups incidents by calendar month and derives statutory safety ratios
   * (TRIR = total recordable incident rate, LTIR = lost-time injury rate)
   * using the OSHA 200,000-hour base. Empty-safe: returns [] when no rows.
   *
   * TRIR  = (recordable incidents * 200000) / hoursWorked
   * LTIR  = (lost-time incidents  * 200000) / hoursWorked
   *   recordable  => medicalAttention === true OR daysLost > 0
   *   lost-time   => daysLost > 0
   * hoursWorked = attendance working + overtime hours for the month (or
   * hoursPerMonth when the caller passes one). A month with no hours has a
   * null rate rather than one built on an assumed headcount.
   */
  async getTrends(
    companyId: string,
    monthsBack = 6,
    hoursPerMonth?: number,
  ): Promise<{
    monthlyTrends: Array<{
      month: string;
      monthKey: string;
      incidents: number;
      nearMisses: number;
      lostDays: number;
      recordable: number;
      lostTime: number;
      hoursWorked: number;
      trir: number | null;
      ltir: number | null;
      target: number;
    }>;
    summary: {
      totalIncidents: number;
      totalNearMisses: number;
      totalLostDays: number;
      hoursWorked: number;
      trir: number | null;
      ltir: number | null;
    };
  }> {
    const rows = await this.repo.find({ where: { companyId } });

    // Build an ordered window of the last `monthsBack` months (inclusive of
    // current month) so charts render a stable axis even with sparse data.
    const now = new Date();
    const buckets = new Map<
      string,
      {
        month: string;
        monthKey: string;
        incidents: number;
        nearMisses: number;
        lostDays: number;
        recordable: number;
        lostTime: number;
      }
    >();
    const monthNames = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];
    for (let i = monthsBack - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      buckets.set(key, {
        month: monthNames[d.getMonth()],
        monthKey: key,
        incidents: 0,
        nearMisses: 0,
        lostDays: 0,
        recordable: 0,
        lostTime: 0,
      });
    }

    const parseMonthKey = (raw?: string | null): string | null => {
      if (!raw) return null;
      const d = new Date(raw);
      if (isNaN(d.getTime())) return null;
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    };

    let totalIncidents = 0;
    let totalNearMisses = 0;
    let totalLostDays = 0;
    let totalRecordable = 0;
    let totalLostTime = 0;

    for (const r of rows) {
      const key =
        parseMonthKey(r.incidentDate) ??
        parseMonthKey(r.reportedDate) ??
        parseMonthKey(r.createdAt ? r.createdAt.toISOString() : null);
      const bucket = key ? buckets.get(key) : undefined;

      // Only incidents inside the window count toward the totals.
      if (!bucket) continue;
      const days = Number(r.daysLost) || 0;
      const nearMiss = isNearMiss(r);
      const lostTime = isLostTime(r);
      const recordable = isRecordable(r);

      totalIncidents += 1;
      if (nearMiss) totalNearMisses += 1;
      totalLostDays += days;
      if (recordable) totalRecordable += 1;
      if (lostTime) totalLostTime += 1;

      bucket.incidents += 1;
      if (nearMiss) bucket.nearMisses += 1;
      bucket.lostDays += days;
      if (recordable) bucket.recordable += 1;
      if (lostTime) bucket.lostTime += 1;
    }

    const first = new Date(now.getFullYear(), now.getMonth() - monthsBack + 1, 1);
    const attendance =
      hoursPerMonth && hoursPerMonth > 0
        ? null
        : await attendanceHoursByMonth(this.attendanceRepo, companyId, first);
    const hoursFor = (key: string) =>
      attendance ? (attendance.get(key) ?? 0) : (hoursPerMonth as number);

    const monthlyTrends = Array.from(buckets.values()).map((b) => {
      const hoursWorked = hoursFor(b.monthKey);
      return {
        ...b,
        hoursWorked,
        trir: oshaRate(b.recordable, hoursWorked),
        ltir: oshaRate(b.lostTime, hoursWorked),
        target: 2.0,
      };
    });
    const totalHours = monthlyTrends.reduce((s, m) => s + m.hoursWorked, 0);

    return {
      monthlyTrends,
      summary: {
        totalIncidents,
        totalNearMisses,
        totalLostDays,
        hoursWorked: totalHours,
        trir: oshaRate(totalRecordable, totalHours),
        ltir: oshaRate(totalLostTime, totalHours),
      },
    };
  }

  /**
   * Incident breakdowns for the analytics dashboard, computed from the flat
   * incident rows. Empty-safe: returns empty arrays when no rows exist.
   *   - incidentsByShift: buckets on the hour parsed from `incidentTime`
   *     (Morning 06:00-13:59, Afternoon 14:00-21:59, Night 22:00-05:59).
   *     Rows without a parseable time fall into Morning (the default shift).
   *   - rootCauses: groups on `rootCause`, falling back to `type` then 'Other'.
   */
  async getBreakdowns(companyId: string): Promise<{
    incidentsByShift: Array<{ shift: string; count: number; percentage: number }>;
    rootCauses: Array<{ cause: string; count: number; percentage: number }>;
  }> {
    const rows = await this.repo.find({ where: { companyId } });
    const total = rows.length;
    const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);

    const shiftLabels = ['Morning (6AM-2PM)', 'Afternoon (2PM-10PM)', 'Night (10PM-6AM)'];
    const shiftCounts = [0, 0, 0];
    const parseHour = (raw?: string | null): number | null => {
      if (!raw) return null;
      const m = String(raw).match(/(\d{1,2})\s*:?\s*(\d{2})?\s*(am|pm)?/i);
      if (!m) return null;
      let h = parseInt(m[1], 10);
      if (isNaN(h)) return null;
      const ap = (m[3] || '').toLowerCase();
      if (ap === 'pm' && h < 12) h += 12;
      if (ap === 'am' && h === 12) h = 0;
      return h % 24;
    };
    for (const r of rows) {
      const h = parseHour(r.incidentTime);
      let idx = 0; // default: Morning
      if (h !== null) {
        if (h >= 6 && h < 14) idx = 0;
        else if (h >= 14 && h < 22) idx = 1;
        else idx = 2;
      }
      shiftCounts[idx] += 1;
    }
    const incidentsByShift = shiftLabels.map((shift, i) => ({
      shift,
      count: shiftCounts[i],
      percentage: pct(shiftCounts[i]),
    }));

    const causeMap = new Map<string, number>();
    for (const r of rows) {
      const key = (r.rootCause || r.type || 'Other').trim() || 'Other';
      causeMap.set(key, (causeMap.get(key) || 0) + 1);
    }
    const rootCauses = Array.from(causeMap.entries())
      .map(([cause, count]) => ({ cause, count, percentage: pct(count) }))
      .sort((a, b) => b.count - a.count);

    return { incidentsByShift, rootCauses };
  }

  async create(data: Partial<SafetyIncident> & { companyId: string }): Promise<SafetyIncident> {
    return this.repo.save(this.repo.create(data));
  }

  async update(id: string, data: Partial<SafetyIncident>): Promise<SafetyIncident> {
    const entity = await this.findOne(id);
    // The lifecycle moves only through its own steps.
    const {
      status,
      incidentNumber,
      reportedBy,
      reportedDate,
      investigator,
      correctiveActions,
      closedAt,
      closedBy,
      companyId,
      ...rest
    } = data as any;
    Object.assign(entity, rest);
    return this.repo.save(entity);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    if (entity.status !== 'reported') {
      throw new BadRequestException('Only an incident not yet under investigation can be deleted');
    }
    await this.repo.remove(entity);
  }
}
