import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PmScheduleTaskEntity } from '../entities/pm-schedule-task.entity';
import { companyOr, TenantContext } from '../../../common/tenancy/tenant-context';
import { workflowReport } from './workflow-report';

@Injectable()
export class PmScheduleService {
  constructor(
    @InjectRepository(PmScheduleTaskEntity)
    private readonly repo: Repository<PmScheduleTaskEntity>,
  ) {}

  async findAll(
    companyId = companyOr(undefined, 'default'),
    status?: string,
  ): Promise<PmScheduleTaskEntity[]> {
    const where: any = { companyId };
    if (status) where.status = status;
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<PmScheduleTaskEntity> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Schedule task ${id} not found`);
    return row;
  }

  async create(data: Partial<PmScheduleTaskEntity>): Promise<PmScheduleTaskEntity> {
    const row = this.repo.create({ companyId: companyOr(undefined, 'default'), ...data });
    return this.repo.save(row);
  }

  async update(id: string, data: Partial<PmScheduleTaskEntity>): Promise<PmScheduleTaskEntity> {
    const row = await this.findOne(id);
    const { id: _id, createdAt, updatedAt, ...rest } = data as any;
    Object.assign(row, rest);
    return this.repo.save(row);
  }

  async remove(id: string): Promise<void> {
    const result = await this.repo.delete(id);
    if (result.affected === 0) throw new NotFoundException(`Schedule task ${id} not found`);
  }

  /** Phase timing vs baseline, bottlenecks, monthly throughput and assignee load (months = 3..24). */
  async workflowReport(months = 6, today = new Date().toISOString().slice(0, 10)) {
    const rows = await this.findAll();
    return workflowReport(
      rows.map((r) => ({
        id: r.id,
        name: r.name ?? '',
        phase: r.phase ?? null,
        status: r.status ?? null,
        progress: Number(r.progress) || 0,
        assignee: r.assignee ?? null,
        start: r.startDate ?? null,
        end: r.endDate ?? null,
        baselineStart: r.baselineStart ?? null,
        baselineEnd: r.baselineEnd ?? null,
      })),
      today,
      Math.min(24, Math.max(3, Math.round(months) || 6)),
    );
  }

  /** Record the current dates of every schedule task as the new baseline. */
  async saveBaseline(): Promise<{ tasks: number; baselinedAt: Date }> {
    const rows = await this.findAll();
    const baselinedAt = new Date();
    const by = TenantContext.current()?.username ?? 'system';
    for (const r of rows) {
      Object.assign(r, {
        baselineStart: r.startDate,
        baselineEnd: r.endDate,
        baselinedAt,
        baselinedBy: by,
      });
    }
    await this.repo.save(rows);
    return { tasks: rows.length, baselinedAt };
  }

  /** Planned (baseline) vs current duration and end-date slip for each baselined task. */
  async baselineVariance() {
    const days = (a?: string, b?: string) =>
      a && b ? Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86_400_000) + 1 : 0;
    return (await this.findAll())
      .filter((r) => r.baselineStart && r.baselineEnd)
      .map((r) => {
        const slip = days(r.baselineEnd, r.endDate) - 1;
        return {
          id: r.id,
          task: r.name,
          baselineStart: r.baselineStart,
          baselineEnd: r.baselineEnd,
          startDate: r.startDate,
          endDate: r.endDate,
          plannedDays: days(r.baselineStart, r.baselineEnd),
          actualDays: days(r.startDate, r.endDate),
          variance: slip,
          status: slip > 0 ? 'Delayed' : slip < 0 ? 'Ahead' : 'On Track',
          baselinedAt: r.baselinedAt,
          baselinedBy: r.baselinedBy,
        };
      });
  }

  /**
   * Aggregate schedule tasks into phase-level progress rollups.
   * Backs the phase-progress / workflow / phase-2 pages. Read-only derivation
   * over pm_schedule_tasks — no separate phases table required.
   */
  async getPhases(companyId = companyOr(undefined, 'default')): Promise<
    Array<{
      phase: string;
      taskCount: number;
      progress: number;
      status: string;
      startDate: string | null;
      endDate: string | null;
      tasks: Array<{
        id: string;
        name: string;
        status: string;
        progress: number;
        assignee: string | null;
      }>;
    }>
  > {
    const rows = await this.repo.find({
      where: { companyId },
      order: { phase: 'ASC', createdAt: 'ASC' },
    });

    const byPhase = new Map<string, PmScheduleTaskEntity[]>();
    for (const row of rows) {
      const key = (row.phase && String(row.phase).trim()) || 'Unassigned';
      if (!byPhase.has(key)) byPhase.set(key, []);
      byPhase.get(key)!.push(row);
    }

    const result: Array<{
      phase: string;
      taskCount: number;
      progress: number;
      status: string;
      startDate: string | null;
      endDate: string | null;
      tasks: Array<{
        id: string;
        name: string;
        status: string;
        progress: number;
        assignee: string | null;
      }>;
    }> = [];

    for (const [phase, tasks] of byPhase.entries()) {
      const taskCount = tasks.length;
      const progress =
        taskCount === 0
          ? 0
          : Math.round(tasks.reduce((sum, t) => sum + (Number(t.progress) || 0), 0) / taskCount);

      let status: string;
      if (progress >= 100) status = 'completed';
      else if (tasks.some((t) => String(t.status).toLowerCase().includes('block')))
        status = 'blocked';
      else if (
        progress > 0 ||
        tasks.some((t) => String(t.status).toLowerCase().includes('progress'))
      )
        status = 'in-progress';
      else status = 'pending';

      const startDates = tasks
        .map((t) => t.startDate)
        .filter(Boolean)
        .sort();
      const endDates = tasks
        .map((t) => t.endDate)
        .filter(Boolean)
        .sort();

      result.push({
        phase,
        taskCount,
        progress,
        status,
        startDate: startDates.length ? startDates[0] : null,
        endDate: endDates.length ? endDates[endDates.length - 1] : null,
        tasks: tasks.map((t) => ({
          id: t.id,
          name: t.name,
          status: t.status,
          progress: Number(t.progress) || 0,
          assignee: t.assignee || null,
        })),
      });
    }

    return result;
  }
}
