import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { selfApprovalAllowed } from '../../../common/approvals/segregation-of-duties';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { TalentAssessmentDto } from '../dto/talent-assessment.dto';
import { Employee } from '../entities/employee.entity';
import { PerformanceReview } from '../entities/performance-review.entity';
import { SuccessionPlan } from '../entities/succession-plan.entity';
import { sessionEmployee } from './session-employee';
import { latestRatings, talentRows } from './talent-insights';
import {
  isPosition,
  positionRows,
  sanitizePlanPatch,
  successionAnalytics,
  successionBench,
  successionCoverage,
} from './succession-insights';

@Injectable()
export class SuccessionPlanService {
  constructor(
    @InjectRepository(SuccessionPlan)
    private readonly repo: Repository<SuccessionPlan>,
    @InjectRepository(Employee)
    private readonly employees: Repository<Employee>,
    @InjectRepository(PerformanceReview)
    private readonly reviews: Repository<PerformanceReview>,
    private readonly dataSource: DataSource,
  ) {}

  async findAll(companyId: string, recordType?: string): Promise<SuccessionPlan[]> {
    const where: Record<string, any> = { companyId };
    if (recordType) where.recordType = recordType;
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<SuccessionPlan> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) throw new NotFoundException(`Succession plan ${id} not found`);
    return entity;
  }

  async create(
    data: Partial<SuccessionPlan> & { companyId: string; recordType: string },
  ): Promise<SuccessionPlan> {
    const entity = this.repo.create(data);
    return this.repo.save(entity);
  }

  async update(id: string, data: Partial<SuccessionPlan>): Promise<SuccessionPlan> {
    const entity = await this.findOne(id);
    Object.assign(entity, data);
    return this.repo.save(entity);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    await this.repo.remove(entity);
  }

  /** Rows the succession reports are computed from (company scoped). */
  private rows(companyId: string): Promise<SuccessionPlan[]> {
    return this.repo.find({ where: { companyId } });
  }

  /** GET /hr/succession-plans/analytics (reports/analytics). */
  async analytics(companyId: string) {
    return successionAnalytics(await this.rows(companyId));
  }

  /** GET /hr/succession-plans/coverage (reports/coverage), per department. */
  async coverage(companyId: string) {
    return successionCoverage(await this.rows(companyId));
  }

  /** GET /hr/succession-plans/bench-strength (reports/bench-strength), per plan. */
  async benchStrength(companyId: string) {
    return successionBench(await this.rows(companyId));
  }

  /** GET /hr/succession-plans/positions: plans with status, risk and profile. */
  async positions(companyId: string) {
    return positionRows(await this.rows(companyId));
  }

  /**
   * PATCH /hr/succession-plans/:id/plan: validated partial update of a plan,
   * merged into its data (the generic PUT replaces data wholesale).
   */
  async patchPlan(id: string, patch: Record<string, any>) {
    const entity = await this.findOne(id);
    if (!isPosition(entity))
      throw new BadRequestException('Only succession plans can be edited here');
    let clean: Record<string, any>;
    try {
      clean = sanitizePlanPatch(patch);
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }
    entity.data = { ...(entity.data ?? {}), ...clean };
    if (clean.positionTitle) entity.title = clean.positionTitle;
    await this.repo.save(entity);
    return positionRows([entity])[0];
  }

  // ------------------------------------------------------------- talent pool

  /** GET /hr/succession-plans/talent: assessed employees with performance, potential and 9-box. */
  async talent(companyId: string) {
    const rows = await this.rows(companyId);
    const assessments = rows.filter((r) => r.recordType === 'talent');
    const ids = Array.from(
      new Set(assessments.map((a) => String(a.data?.employeeId ?? '')).filter(Boolean)),
    );
    if (!ids.length) return [];
    const [staff, reviews] = await Promise.all([
      this.employees.find({ where: { id: In(ids) }, relations: ['department', 'designation'] }),
      this.reviews.find({ where: { employeeId: In(ids) } }),
    ]);
    return talentRows(staff, assessments, latestRatings(reviews as any), rows);
  }

  /** POST /hr/succession-plans/talent: create or replace an employee's potential assessment. */
  async assessTalent(companyId: string, dto: TalentAssessmentDto) {
    const e = await this.employees.findOne({ where: { id: dto.employeeId } });
    if (!e) throw new NotFoundException('Employee not found');
    if (!selfApprovalAllowed()) {
      const me = await sessionEmployee(this.dataSource);
      if (me && me.id === e.id)
        throw new ForbiddenException('You cannot assess your own potential');
    }
    const clean = (xs?: string[]) => (xs ?? []).map((x) => x.trim()).filter(Boolean);
    const existing = (await this.repo.find({ where: { companyId, recordType: 'talent' } })).find(
      (r) => r.data?.employeeId === e.id,
    );
    const data = {
      employeeId: e.id,
      employeeCode: e.employeeCode,
      potential: dto.potential,
      strengths: clean(dto.strengths),
      developmentAreas: clean(dto.developmentAreas),
      careerAspirations: clean(dto.careerAspirations),
      notes: dto.notes?.trim() ?? '',
      assessedBy: TenantContext.current()?.username ?? 'system',
      assessedAt: new Date().toISOString(),
    };
    const name = e.fullName || [e.firstName, e.lastName].filter(Boolean).join(' ');
    const entity = existing ?? this.repo.create({ companyId, recordType: 'talent' });
    entity.title = name;
    entity.status = 'assessed';
    entity.data = {
      ...(existing?.data ?? {}),
      ...data,
      history: [
        ...(Array.isArray(existing?.data?.history) ? existing!.data.history : []),
        { at: data.assessedAt, by: data.assessedBy, potential: dto.potential },
      ],
    };
    await this.repo.save(entity);
    return (await this.talent(companyId)).find((t) => t.employeeId === e.id);
  }
}
