import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { PmResourceAllocationEntity } from '../entities/pm-resource-allocation.entity';
import { companyOr } from '../../../common/tenancy/tenant-context';
import { PmResourceAllocationDto } from '../dto/pm-resource-request.dto';

export interface ResourceConflict {
  /** Stable id of the pair: the two allocation ids, sorted, joined by ':'. */
  id: string;
  resource: string;
  role: string | null;
  type: 'Over-allocation';
  severity: 'High' | 'Medium' | 'Low';
  description: string;
  overlapStart: string;
  overlapEnd: string;
  totalAllocation: number;
  projects: string[];
  allocations: PmResourceAllocationEntity[];
}

const day = (s?: string | null): string | null => {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};

const nextDay = (d: string): string => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + 1);
  return x.toISOString().slice(0, 10);
};
const prevDay = (d: string): string => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() - 1);
  return x.toISOString().slice(0, 10);
};

/** Who an allocation books: the resource id when there is one, else the name. */
const resourceKey = (a: PmResourceAllocationEntity) =>
  (a.resourceId || a.resourceName || '').trim().toLowerCase();

@Injectable()
export class PmResourceAllocationsService {
  constructor(
    @InjectRepository(PmResourceAllocationEntity)
    private readonly repo: Repository<PmResourceAllocationEntity>,
  ) {}

  async findAll(
    companyId = companyOr(undefined, 'default'),
    status?: string,
    projectId?: string,
  ): Promise<PmResourceAllocationEntity[]> {
    const where: any = { companyId: companyOr(companyId, 'default') };
    if (status) where.status = status;
    if (projectId) where.projectId = projectId;
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<PmResourceAllocationEntity> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Resource allocation ${id} not found`);
    return row;
  }

  private checkDates(data: { startDate?: string | null; endDate?: string | null }) {
    const s = day(data.startDate);
    const e = day(data.endDate);
    if (data.startDate && !s) throw new BadRequestException('startDate is not a date');
    if (data.endDate && !e) throw new BadRequestException('endDate is not a date');
    if (s && e && e < s) throw new BadRequestException('endDate is before startDate');
  }

  async create(
    data: PmResourceAllocationDto & { requestId?: string },
  ): Promise<PmResourceAllocationEntity> {
    this.checkDates(data);
    const row = this.repo.create({ ...data, companyId: companyOr(undefined, 'default') });
    return this.repo.save(row);
  }

  async update(id: string, data: PmResourceAllocationDto): Promise<PmResourceAllocationEntity> {
    const row = await this.findOne(id);
    Object.assign(row, data);
    this.checkDates(row);
    return this.repo.save(row);
  }

  async remove(id: string): Promise<void> {
    const result = await this.repo.delete(id);
    if (result.affected === 0) throw new NotFoundException(`Resource allocation ${id} not found`);
  }

  /**
   * Over-allocations: two active allocations of the same resource whose date
   * ranges overlap and whose percentages add up to more than 100, plus periods
   * where three or more overlapping allocations add up to more than 100 even
   * though no pair does (40% + 40% + 40%). Conflicts whose every pair a
   * planner acknowledged are left out unless asked for.
   */
  async conflicts(includeAcknowledged = false): Promise<ResourceConflict[]> {
    const rows = (await this.findAll(undefined, 'active')).filter(
      (a) => resourceKey(a) && day(a.startDate) && day(a.endDate),
    );
    const byResource = new Map<string, PmResourceAllocationEntity[]>();
    for (const a of rows) {
      const k = resourceKey(a);
      byResource.set(k, [...(byResource.get(k) ?? []), a]);
    }
    const out: ResourceConflict[] = [];
    for (const list of byResource.values()) {
      list.sort((a, b) => day(a.startDate)!.localeCompare(day(b.startDate)!));
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i];
          const b = list[j];
          const start = [day(a.startDate)!, day(b.startDate)!].sort()[1];
          const end = [day(a.endDate)!, day(b.endDate)!].sort()[0];
          if (start > end) continue;
          const total = Number(a.allocation || 0) + Number(b.allocation || 0);
          if (total <= 100) continue;
          const acknowledged =
            (a.acknowledgedOverlaps ?? []).includes(b.id) ||
            (b.acknowledgedOverlaps ?? []).includes(a.id);
          if (acknowledged && !includeAcknowledged) continue;
          const projects = [a, b].map((x) => x.projectName || x.projectPhase || 'Unassigned');
          out.push({
            id: [a.id, b.id].sort().join(':'),
            resource: a.resourceName || a.resourceId,
            role: a.role || b.role || null,
            type: 'Over-allocation',
            severity: total >= 150 ? 'High' : total > 120 ? 'Medium' : 'Low',
            description: `${a.resourceName || a.resourceId} is booked ${total}% from ${start} to ${end} (${a.allocation}% on ${projects[0]}, ${b.allocation}% on ${projects[1]}).`,
            overlapStart: start,
            overlapEnd: end,
            totalAllocation: total,
            projects,
            allocations: [a, b],
          });
        }
      }
    }
    for (const list of byResource.values())
      out.push(...this.cumulativeConflicts(list, includeAcknowledged));
    return out.sort((x, y) => y.totalAllocation - x.totalAllocation);
  }

  /**
   * Sweeps one resource's allocations day range by day range and reports each
   * period where 3+ allocations overlap above 100% without any pair already
   * doing so (those are reported pairwise above).
   */
  private cumulativeConflicts(
    list: PmResourceAllocationEntity[],
    includeAcknowledged: boolean,
  ): ResourceConflict[] {
    if (list.length < 3) return [];
    const points = Array.from(
      new Set(list.flatMap((a) => [day(a.startDate)!, nextDay(day(a.endDate)!)])),
    ).sort();
    const segments: Array<{ start: string; end: string; active: PmResourceAllocationEntity[] }> =
      [];
    for (let k = 0; k < points.length - 1; k++) {
      const start = points[k];
      const end = prevDay(points[k + 1]);
      const active = list.filter((a) => day(a.startDate)! <= start && day(a.endDate)! >= start);
      const pcts = active.map((a) => Number(a.allocation || 0)).sort((x, y) => y - x);
      const total = pcts.reduce((t, n) => t + n, 0);
      if (active.length < 3 || total <= 100 || pcts[0] + pcts[1] > 100) continue;
      const prev = segments[segments.length - 1];
      const sameSet =
        prev &&
        prev.end === prevDay(start) &&
        prev.active
          .map((a) => a.id)
          .sort()
          .join() ===
          active
            .map((a) => a.id)
            .sort()
            .join();
      if (sameSet) prev.end = end;
      else segments.push({ start, end, active });
    }
    const out: ResourceConflict[] = [];
    for (const seg of segments) {
      const a = seg.active;
      let allAcknowledged = true;
      for (let i = 0; i < a.length && allAcknowledged; i++) {
        for (let j = i + 1; j < a.length; j++) {
          if (
            !(a[i].acknowledgedOverlaps ?? []).includes(a[j].id) &&
            !(a[j].acknowledgedOverlaps ?? []).includes(a[i].id)
          ) {
            allAcknowledged = false;
            break;
          }
        }
      }
      if (allAcknowledged && !includeAcknowledged) continue;
      const total = a.reduce((t, x) => t + Number(x.allocation || 0), 0);
      const projects = a.map((x) => x.projectName || x.projectPhase || 'Unassigned');
      const who = a[0].resourceName || a[0].resourceId;
      out.push({
        id: a
          .map((x) => x.id)
          .sort()
          .join(':'),
        resource: who,
        role: a.find((x) => x.role)?.role || null,
        type: 'Over-allocation',
        severity: total >= 150 ? 'High' : total > 120 ? 'Medium' : 'Low',
        description: `${who} is booked ${total}% from ${seg.start} to ${seg.end} across ${a.length} allocations (${a
          .map((x, i) => `${x.allocation}% on ${projects[i]}`)
          .join(', ')}).`,
        overlapStart: seg.start,
        overlapEnd: seg.end,
        totalAllocation: total,
        projects,
        allocations: a,
      });
    }
    return out;
  }

  /** Accept an overlap as intended: it no longer shows up as a conflict. */
  async acknowledgeConflict(allocationId: string, otherAllocationId: string): Promise<void> {
    const rows = await this.repo.find({ where: { id: In([allocationId, otherAllocationId]) } });
    if (rows.length !== 2) throw new NotFoundException('Both allocations must exist');
    const [a, b] = allocationId === rows[0].id ? rows : [rows[1], rows[0]];
    a.acknowledgedOverlaps = Array.from(new Set([...(a.acknowledgedOverlaps ?? []), b.id]));
    await this.repo.save(a);
  }
}
