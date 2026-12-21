import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { KpiAssignment } from '../entities/kpi-assignment.entity';
import { KpiMaster } from '../entities/kpi-master.entity';
import { Employee } from '../entities/employee.entity';
import { kpiProgress, kpiStatus, kpiSummary, parseTarget } from '../performance/kpi-progress';

@Injectable()
export class KpiAssignmentService {
  constructor(
    @InjectRepository(KpiAssignment)
    private readonly repo: Repository<KpiAssignment>,
  ) {}

  async findAll(
    companyId: string,
    filters?: { employeeId?: string; kpiMasterId?: string; status?: string },
  ): Promise<KpiAssignment[]> {
    const where: Record<string, any> = { companyId };
    if (filters?.employeeId) where.employeeId = filters.employeeId;
    if (filters?.kpiMasterId) where.kpiMasterId = filters.kpiMasterId;
    if (filters?.status) where.status = filters.status;
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<KpiAssignment> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) throw new NotFoundException(`KPI assignment ${id} not found`);
    return entity;
  }

  async create(data: Partial<KpiAssignment> & { companyId: string }): Promise<KpiAssignment> {
    const entity = this.repo.create({ status: 'assigned', ...data });
    return this.repo.save(entity);
  }

  async update(id: string, data: Partial<KpiAssignment>): Promise<KpiAssignment> {
    const entity = await this.findOne(id);
    Object.assign(entity, data);
    return this.repo.save(entity);
  }

  private async master(a: KpiAssignment): Promise<KpiMaster | null> {
    return a.kpiMasterId
      ? this.repo.manager.findOne(KpiMaster, { where: { id: a.kpiMasterId } })
      : null;
  }

  private measure(a: KpiAssignment, m: KpiMaster | null) {
    const actual =
      a.actualValue === null || a.actualValue === undefined ? null : Number(a.actualValue);
    const target =
      parseTarget(a.target) ?? (m?.defaultTarget != null ? Number(m.defaultTarget) : null);
    const progress = kpiProgress(actual, target, m?.targetType ?? 'higher_better', {
      min: m?.minValue != null ? Number(m.minValue) : null,
      max: m?.maxValue != null ? Number(m.maxValue) : null,
    });
    return { target, progress, status: kpiStatus(progress, a.dueDate) };
  }

  /** Records the measured value; achievement and status follow from the target. */
  async recordProgress(
    id: string,
    actualValue: number,
  ): Promise<KpiAssignment & { targetValue: number | null }> {
    const a = await this.findOne(id);
    a.actualValue = actualValue;
    const { target, progress, status } = this.measure(a, await this.master(a));
    a.achievementPercent = progress;
    a.status = status;
    a.progressUpdatedAt = new Date();
    a.progressUpdatedBy = TenantContext.current()?.username ?? null;
    const saved = await this.repo.save(a);
    return { ...saved, targetValue: target };
  }

  /** Assignments with their target, achievement and current status (due dates move status to missed). */
  async tracking(filters?: { employeeId?: string }) {
    const rows = await this.repo.find({
      where: filters?.employeeId ? { employeeId: filters.employeeId } : {},
      order: { dueDate: 'ASC' },
    });
    const masterIds = [...new Set(rows.map((r) => r.kpiMasterId).filter(Boolean))];
    const masters = masterIds.length
      ? await this.repo.manager.find(KpiMaster, { where: { id: In(masterIds) } })
      : [];
    const byId = new Map(masters.map((m) => [m.id, m]));
    return rows.map((r) => {
      const m = byId.get(r.kpiMasterId) ?? null;
      const x = this.measure(r, m);
      return {
        ...r,
        title: r.title || m?.kpiName || 'KPI',
        unit: m?.measurementUnit ?? '',
        targetType: m?.targetType ?? 'higher_better',
        targetValue: x.target,
        actualValue: r.actualValue == null ? null : Number(r.actualValue),
        achievementPercent: r.achievementPercent == null ? null : Number(r.achievementPercent),
        weightage: r.weightage == null ? null : Number(r.weightage),
        progressPercent: x.progress,
        status: x.status,
      };
    });
  }

  async summary() {
    const rows = await this.tracking();
    const ids = [...new Set(rows.map((r) => r.employeeId).filter(Boolean))];
    const employees = ids.length
      ? await this.repo.manager.find(Employee, {
          where: { id: In(ids) },
          relations: { department: true },
        })
      : [];
    const emp = new Map(employees.map((e) => [e.id, e]));
    return kpiSummary(
      rows.map((r) => {
        const e = emp.get(r.employeeId);
        return {
          employeeId: r.employeeId,
          employeeName:
            r.employeeName ||
            e?.fullName ||
            [e?.firstName, e?.lastName].filter(Boolean).join(' ') ||
            null,
          department: e?.department?.name ?? null,
          period: r.period ?? null,
          weightage: r.weightage != null ? Number(r.weightage) : null,
          progress: r.achievementPercent,
          status: r.status,
        };
      }),
    );
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    await this.repo.remove(entity);
  }
}
