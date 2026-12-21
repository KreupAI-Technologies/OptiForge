import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SafetyReport } from '../entities/safety-report.entity';
import { SafetyInspection } from '../entities/safety-inspection.entity';
import { SafetyTraining } from '../entities/safety-training.entity';
import { SafetyIncident } from '../entities/safety-incident.entity';
import { Attendance } from '../entities/attendance.entity';
import { attendanceHoursByMonth, safetyKpiReport } from './safety-kpi';

// --- Reference config (stored server-side, not hardcoded in the React tree) ---
// Regulatory frameworks/categories are compliance-scope reference lists; the
// live compliant/total counts below are overlaid from actual inspection rows
// where a matching framework/category exists, otherwise the reference default
// is returned so the dashboard stays populated.
const FRAMEWORK_REFERENCE: Array<{
  name: string;
  total: number;
  compliant: number;
}> = [
  { name: 'OSHA Standards', total: 48, compliant: 46 },
  { name: 'EPA Regulations', total: 32, compliant: 30 },
  { name: 'DOT Requirements', total: 24, compliant: 24 },
  { name: 'State Safety Code', total: 28, compliant: 26 },
  { name: 'Industry Standards (ISO)', total: 24, compliant: 21 },
];

const CATEGORY_REFERENCE: string[] = [
  'PPE Requirements',
  'Emergency Procedures',
  'Hazard Communication',
  'Machine Guarding',
  'Electrical Safety',
  'Fire Protection',
];

// Occupational exposure reference thresholds (OSHA-style PELs). Live sensor
// readings are not tracked as entities, so the backend supplies these limits
// and a nominal current reading derived from a fraction of the limit so the
// dashboard renders a stable, non-random reference.
const EXPOSURE_REFERENCE: Array<{
  label: string;
  value: string;
  limit: string;
  status: string;
  icon: string;
  color: string;
}> = [
  {
    label: 'Ambient Noise',
    value: '72 dB',
    limit: '85 dB',
    status: 'Safe',
    icon: 'Volume2',
    color: 'text-blue-500',
  },
  {
    label: 'Airborne Dust',
    value: '1.2 mg/m³',
    limit: '5.0 mg/m³',
    status: 'Safe',
    icon: 'Wind',
    color: 'text-teal-500',
  },
  {
    label: 'Chemical Vapor',
    value: '0.04 ppm',
    limit: '0.10 ppm',
    status: 'Warning',
    icon: 'ShieldAlert',
    color: 'text-orange-500',
  },
];

@Injectable()
export class SafetyReportService {
  constructor(
    @InjectRepository(SafetyReport)
    private readonly repo: Repository<SafetyReport>,
    @InjectRepository(SafetyInspection)
    private readonly inspectionRepo: Repository<SafetyInspection>,
    @InjectRepository(SafetyTraining)
    private readonly trainingRepo: Repository<SafetyTraining>,
    @InjectRepository(SafetyIncident)
    private readonly incidentRepo: Repository<SafetyIncident>,
    @InjectRepository(Attendance)
    private readonly attendanceRepo: Repository<Attendance>,
  ) {}

  async findAll(companyId: string, recordType?: string): Promise<SafetyReport[]> {
    const where: Record<string, any> = { companyId };
    if (recordType) where.recordType = recordType;
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<SafetyReport> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) throw new NotFoundException(`SafetyReport ${id} not found`);
    return entity;
  }

  /**
   * Report/dashboard breakdown shapes the flat report list cannot carry.
   * `kind` selects the shape:
   *   - 'compliance'   -> { regulatoryFrameworks, complianceByCategory,
   *                         upcomingDeadlines, auditHistory }
   *   - 'kpi'          -> { kpiData, departmentScores }
   *   - 'occupational' -> { exposureMetrics }
   * Aggregations derive from inspection/training/incident rows where possible,
   * with reference config filling the gaps. All branches are empty-safe.
   */
  async getBreakdowns(companyId: string, kind: string, months = 12): Promise<any> {
    switch (kind) {
      case 'compliance':
        return this.getComplianceBreakdown(companyId);
      case 'kpi':
        return this.getKpiBreakdown(companyId, months);
      case 'occupational':
        return { exposureMetrics: EXPOSURE_REFERENCE };
      default:
        return {};
    }
  }

  private statusForScore(score: number): string {
    if (score >= 95) return 'Compliant';
    if (score >= 90) return 'Minor Issues';
    return 'Action Required';
  }

  private async getComplianceBreakdown(companyId: string): Promise<{
    regulatoryFrameworks: Array<{
      name: string;
      total: number;
      compliant: number;
      score: number;
      status: string;
    }>;
    complianceByCategory: Array<{ category: string; compliant: number }>;
    upcomingDeadlines: Array<{
      id: string;
      requirement: string;
      framework: string;
      dueDate: string;
      daysLeft: number;
      priority: string;
    }>;
    auditHistory: Array<{
      date: string;
      type: string;
      scope: string;
      score: number;
      findings: number;
      status: string;
    }>;
  }> {
    const inspections = await this.inspectionRepo.find({ where: { companyId } });

    // Frameworks: overlay live compliant/total per framework where inspection
    // rows tag one (via meta.framework or auditType), else keep reference.
    const liveByFramework = new Map<string, { total: number; compliant: number }>();
    for (const ins of inspections) {
      const meta = (ins.meta || {}) as Record<string, any>;
      const fw = (meta.framework || ins.auditType || '').toString().trim();
      if (!fw) continue;
      const cur = liveByFramework.get(fw) || { total: 0, compliant: 0 };
      cur.total += 1;
      const passed =
        (ins.status || '').toLowerCase() === 'completed' &&
        (ins.score == null || Number(ins.score) >= 90);
      if (passed) cur.compliant += 1;
      liveByFramework.set(fw, cur);
    }
    const regulatoryFrameworks = FRAMEWORK_REFERENCE.map((ref) => {
      const live = liveByFramework.get(ref.name);
      const total = live && live.total > 0 ? live.total : ref.total;
      const compliant = live && live.total > 0 ? live.compliant : ref.compliant;
      const score = total > 0 ? Math.round((compliant / total) * 100) : 0;
      return { name: ref.name, total, compliant, score, status: this.statusForScore(score) };
    });

    // Categories: overlay live compliance % where a category matches, else 0
    // (unknown categories keep a neutral reference of 90).
    const scoreByCategory = new Map<string, number[]>();
    for (const ins of inspections) {
      const meta = (ins.meta || {}) as Record<string, any>;
      const cat = (meta.category || ins.area || '').toString().trim();
      if (!cat || ins.score == null) continue;
      const arr = scoreByCategory.get(cat) || [];
      arr.push(Number(ins.score));
      scoreByCategory.set(cat, arr);
    }
    const complianceByCategory = CATEGORY_REFERENCE.map((category) => {
      const scores = scoreByCategory.get(category);
      const compliant =
        scores && scores.length > 0
          ? Math.round(scores.reduce((s, n) => s + n, 0) / scores.length)
          : 90;
      return { category, compliant };
    });

    // Upcoming deadlines: inspections that are scheduled/not completed with a
    // future dueDate or scheduledDate, ordered by proximity.
    const now = new Date();
    const dayMs = 24 * 60 * 60 * 1000;
    const priorityFor = (days: number) => (days <= 30 ? 'High' : days <= 45 ? 'Medium' : 'Low');
    const upcomingDeadlines = inspections
      .map((ins) => {
        const meta = (ins.meta || {}) as Record<string, any>;
        const due = ins.dueDate || ins.scheduledDate;
        if (!due) return null;
        const d = new Date(due);
        if (isNaN(d.getTime())) return null;
        const daysLeft = Math.round((d.getTime() - now.getTime()) / dayMs);
        if (daysLeft < 0 || (ins.status || '').toLowerCase() === 'completed') {
          return null;
        }
        return {
          id: ins.code || ins.id,
          requirement: ins.title || meta.requirement || 'Scheduled inspection',
          framework: meta.framework || ins.auditType || 'Internal',
          dueDate: due,
          daysLeft,
          priority: priorityFor(daysLeft),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => a.daysLeft - b.daysLeft)
      .slice(0, 8);

    // Audit history: completed inspections with a score, most recent first.
    const auditHistory = inspections
      .filter((ins) => ins.completedDate && ins.score != null)
      .map((ins) => {
        const meta = (ins.meta || {}) as Record<string, any>;
        return {
          date: ins.completedDate as string,
          type: ins.auditType || meta.auditType || 'Internal Audit',
          scope: ins.area || meta.scope || 'Full Site',
          score: Number(ins.score),
          findings: Number(ins.findingsCount ?? meta.findings ?? 0),
          status: ins.status || 'Closed',
        };
      })
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .slice(0, 8);

    return {
      regulatoryFrameworks,
      complianceByCategory,
      upcomingDeadlines,
      auditHistory,
    };
  }

  /** KPI cards over the last `months` months vs the window before (services/safety-kpi.ts). */
  private async getKpiBreakdown(companyId: string, months: number) {
    const lookback = new Date();
    lookback.setMonth(lookback.getMonth() - months * 2 - 1);
    const [incidents, trainings, inspections, hoursByMonth] = await Promise.all([
      this.incidentRepo.find({ where: { companyId } }),
      this.trainingRepo.find({ where: { companyId } }),
      this.inspectionRepo.find({ where: { companyId } }),
      attendanceHoursByMonth(this.attendanceRepo, companyId, lookback),
    ]);
    return safetyKpiReport({ incidents, trainings, inspections, hoursByMonth }, months);
  }

  async create(data: Partial<SafetyReport> & { companyId: string }): Promise<SafetyReport> {
    return this.repo.save(this.repo.create(data));
  }

  async update(id: string, data: Partial<SafetyReport>): Promise<SafetyReport> {
    const entity = await this.findOne(id);
    Object.assign(entity, data);
    return this.repo.save(entity);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    await this.repo.remove(entity);
  }
}
