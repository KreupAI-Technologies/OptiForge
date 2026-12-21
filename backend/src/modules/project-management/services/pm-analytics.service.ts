import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Project } from '../../project/entities/project.entity';
import { ProjectMilestone } from '../entities/project-milestone.entity';
import { ProjectTask } from '../entities/project-task.entity';
import { PmQualityInspectionEntity as PmQualityInspection } from '../entities/pm-quality-inspection.entity';
import { ProjectIssueEntity as ProjectIssue } from '../entities/project-issue.entity';
import { projectPerformance } from './project-performance';

const ymd = (d: unknown): string | null => {
  if (!d) return null;
  const t = new Date(d as any);
  return Number.isNaN(t.getTime()) ? null : t.toISOString().slice(0, 10);
};

const ACTIVE_STATUSES = ['active', 'in progress', 'in_progress'];
const COMPLETED_STATUSES = ['completed', 'complete'];
const DELAYED_STATUSES = ['delayed', 'on_hold', 'on hold'];

function num(v: any): number {
  const n = typeof v === 'string' ? parseFloat(v) : v;
  return Number.isFinite(n) ? n : 0;
}

@Injectable()
export class PmAnalyticsService {
  constructor(
    @InjectRepository(Project)
    private readonly projectRepository: Repository<Project>,
    private readonly dataSource: DataSource,
  ) {}

  /** SPI/CPI, milestones, quality and issues per project plus portfolio trends (tenant-filtered). */
  async getPerformance(today = new Date().toISOString().slice(0, 10)) {
    const ds = this.dataSource;
    const [projects, milestones, tasks, inspections, issues] = await Promise.all([
      this.projectRepository.find(),
      ds.getRepository(ProjectMilestone).find(),
      ds
        .getRepository(ProjectTask)
        .find({ select: { id: true, projectId: true, status: true, updatedAt: true } }),
      ds.getRepository(PmQualityInspection).find(),
      ds.getRepository(ProjectIssue).find({
        select: {
          id: true,
          projectNumber: true,
          projectName: true,
          status: true,
          priority: true,
        },
      }),
    ]);
    return projectPerformance(
      {
        projects: projects.map((p) => ({
          id: p.id,
          code: p.projectCode ?? null,
          name: p.name,
          status: p.status ?? null,
          start: ymd(p.plannedStart ?? p.startDate),
          end: ymd(p.plannedEnd ?? p.endDate),
          progress: num(p.progress),
          budget: num(p.budgetAllocated),
          actualCost: num(p.totalExpenditure) > 0 ? num(p.totalExpenditure) : num(p.budgetSpent),
          client: p.clientName ?? null,
          manager: p.projectManagerId || p.managerId || null,
        })),
        milestones: milestones.map((m) => ({
          projectId: m.projectId,
          name: m.name ?? null,
          dueDate: ymd(m.dueDate),
          completedDate: ymd(m.completedDate),
          status: m.status ?? null,
        })),
        tasks: tasks.map((t) => ({
          projectId: t.projectId,
          status: t.status ?? null,
          closedOn: ymd(t.updatedAt),
        })),
        inspections: inspections.map((i) => ({
          projectId: i.projectId ?? null,
          projectName: i.projectName ?? null,
          date: ymd(i.inspectionDate),
          passed: num(i.passed),
          failed: num(i.failed),
          defects: num(i.defects),
          criticalDefects: num(i.criticalDefects),
        })),
        issues: issues.map((i) => ({
          projectRef: i.projectNumber || i.projectName || null,
          status: i.status ?? null,
          priority: i.priority ?? null,
        })),
      },
      today,
    );
  }

  async getSummary() {
    const projects = await this.projectRepository.find();

    const norm = (s: string) => (s || '').toLowerCase();
    const totalProjects = projects.length;
    const activeProjects = projects.filter((p) => ACTIVE_STATUSES.includes(norm(p.status))).length;
    const completedProjects = projects.filter((p) =>
      COMPLETED_STATUSES.includes(norm(p.status)),
    ).length;
    const delayedProjects = projects.filter((p) =>
      DELAYED_STATUSES.includes(norm(p.status)),
    ).length;

    const totalRevenue = projects.reduce((sum, p) => sum + num(p.budgetAllocated), 0);
    const totalCost = projects.reduce((sum, p) => sum + num(p.budgetSpent), 0);
    const profitMargin =
      totalRevenue > 0 ? Math.round(((totalRevenue - totalCost) / totalRevenue) * 1000) / 10 : 0;
    const onTimeDelivery =
      totalProjects > 0 ? Math.round(((totalProjects - delayedProjects) / totalProjects) * 100) : 0;

    // Group by project type
    const typeMap = new Map<string, { count: number; revenue: number; cost: number }>();
    for (const p of projects) {
      const key = p.projectType || 'Uncategorized';
      const entry = typeMap.get(key) || { count: 0, revenue: 0, cost: 0 };
      entry.count += 1;
      entry.revenue += num(p.budgetAllocated);
      entry.cost += num(p.budgetSpent);
      typeMap.set(key, entry);
    }
    const palette = [
      'bg-blue-500',
      'bg-cyan-500',
      'bg-green-500',
      'bg-purple-500',
      'bg-orange-500',
      'bg-pink-500',
    ];
    const projectTypeMetrics = Array.from(typeMap.entries()).map(([type, v], i) => ({
      type,
      count: v.count,
      revenue: v.revenue,
      cost: v.cost,
      avgDuration: 0,
      successRate: v.revenue > 0 ? Math.round(((v.revenue - v.cost) / v.revenue) * 100) : 0,
      color: palette[i % palette.length],
    }));

    // Top projects by allocated budget (revenue)
    const topProjects = [...projects]
      .sort((a, b) => num(b.budgetAllocated) - num(a.budgetAllocated))
      .slice(0, 5)
      .map((p) => {
        const revenue = num(p.budgetAllocated);
        const cost = num(p.budgetSpent);
        const profit = revenue - cost;
        return {
          name: p.name,
          revenue,
          profit,
          margin: revenue > 0 ? Math.round((profit / revenue) * 100) : 0,
          status: p.status,
        };
      });

    return {
      metrics: {
        totalProjects,
        activeProjects,
        completedProjects,
        delayedProjects,
        totalRevenue,
        totalCost,
        profitMargin,
        onTimeDelivery,
      },
      projectTypeMetrics,
      topProjects,
    };
  }
}
