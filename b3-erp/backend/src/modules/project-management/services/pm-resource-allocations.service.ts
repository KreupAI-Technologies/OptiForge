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

  async create(data: PmResourceAllocationDto & { requestId?: string }): Promise<PmResourceAllocationEntity> {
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
   * ranges overlap and whose percentages add up to more than 100. Pairs a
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
            (a.acknowledgedOverlaps ?? []).includes(b.id) || (b.acknowledgedOverlaps ?? []).includes(a.id);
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
    return out.sort((x, y) => y.totalAllocation - x.totalAllocation);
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
