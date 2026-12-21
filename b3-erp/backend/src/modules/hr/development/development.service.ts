import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { Employee } from '../entities/employee.entity';
import { SuccessionPlan } from '../entities/succession-plan.entity';
import { SuccessionPlanService } from '../services/succession-plan.service';
import { positionRows } from '../services/succession-insights';
import {
  AddActivityDto,
  ClosePlanDto,
  CreateDevelopmentPlanDto,
  UpdateActivityDto,
  UpdateDevelopmentPlanDto,
} from './development.dto';
import {
  ACTIVITY_TYPES,
  ActivityType,
  activitiesOf,
  activityRows,
  developmentSummary,
  planView,
  readinessRows,
} from './development-view';

const RECORD_TYPE = 'talent-development';
const actorName = () => TenantContext.current()?.username ?? 'system';
const nameOf = (e: Employee) =>
  e.fullName || [e.firstName, e.lastName].filter(Boolean).join(' ') || e.employeeCode;
const day = (v?: string) => (v ? v.slice(0, 10) : undefined);

/**
 * Individual development plans (hr_succession_plans rows of type
 * `talent-development`) and the successor readiness view built from the
 * succession plans, talent assessments and these plans.
 */
@Injectable()
export class DevelopmentPlanService {
  constructor(
    @InjectRepository(SuccessionPlan)
    private readonly repo: Repository<SuccessionPlan>,
    @InjectRepository(Employee)
    private readonly employees: Repository<Employee>,
    private readonly succession: SuccessionPlanService,
  ) {}

  private companyId(): string {
    const id = TenantContext.current()?.companyId;
    if (!id) throw new BadRequestException('Choose a company first');
    return id;
  }

  private async employee(id: string): Promise<Employee> {
    const e = await this.employees.findOne({
      where: { id },
      relations: ['department', 'designation'],
    });
    if (!e) throw new NotFoundException('Employee not found');
    return e;
  }

  private async plans(): Promise<SuccessionPlan[]> {
    return this.repo.find({
      where: { companyId: this.companyId(), recordType: RECORD_TYPE },
      order: { updatedAt: 'DESC' },
    });
  }

  async list() {
    const views = (await this.plans()).map((r) => planView(r));
    return { summary: developmentSummary(views), plans: views };
  }

  /** GET hr/development-plans/activities?type=: one activity type across every plan. */
  async activities(type: string) {
    if (!(ACTIVITY_TYPES as readonly string[]).includes(type))
      throw new BadRequestException(`type must be one of ${ACTIVITY_TYPES.join(', ')}`);
    const views = (await this.plans()).map((r) => planView(r));
    return activityRows(views, type as ActivityType);
  }

  async get(id: string) {
    return planView(await this.load(id));
  }

  private async load(id: string): Promise<SuccessionPlan> {
    const row = await this.repo.findOne({
      where: { id, companyId: this.companyId(), recordType: RECORD_TYPE },
    });
    if (!row) throw new NotFoundException('Development plan not found');
    return row;
  }

  /** Read-modify-write of one plan's jsonb under a row lock. */
  private async mutate(id: string, fn: (row: SuccessionPlan) => void) {
    const companyId = this.companyId();
    const saved = await this.repo.manager.transaction(async (m) => {
      const row = await m.getRepository(SuccessionPlan).findOne({
        where: { id, companyId, recordType: RECORD_TYPE },
        lock: { mode: 'pessimistic_write' },
      });
      if (!row) throw new NotFoundException('Development plan not found');
      fn(row);
      return m.getRepository(SuccessionPlan).save(row);
    });
    return planView(saved);
  }

  private assertOpen(row: SuccessionPlan) {
    if ((row.status ?? 'active') !== 'active')
      throw new BadRequestException(`This plan is ${row.status}`);
  }

  private async mentorFields(mentorEmployeeId: string | undefined, employeeId: string) {
    if (!mentorEmployeeId) return {};
    if (mentorEmployeeId === employeeId)
      throw new BadRequestException('An employee cannot mentor themselves');
    const m = await this.employee(mentorEmployeeId);
    return { mentorEmployeeId: m.id, mentorName: nameOf(m) };
  }

  private async successionFields(successionPlanId?: string) {
    if (!successionPlanId) return {};
    const plan = await this.repo.findOne({
      where: { id: successionPlanId, companyId: this.companyId() },
    });
    if (!plan || plan.recordType === RECORD_TYPE)
      throw new BadRequestException('Succession plan not found');
    return { successionPlanId: plan.id, targetRole: plan.data?.positionTitle ?? plan.title };
  }

  private static checkDates(start?: string, target?: string) {
    if (start && target && target < start)
      throw new BadRequestException('Target date must be on or after the start date');
  }

  async create(dto: CreateDevelopmentPlanDto) {
    const companyId = this.companyId();
    const e = await this.employee(dto.employeeId);
    DevelopmentPlanService.checkDates(dto.startDate, dto.targetDate);
    const open = (await this.plans()).find(
      (r) => r.data?.employeeId === e.id && (r.status ?? 'active') === 'active',
    );
    if (open) throw new ConflictException(`${nameOf(e)} already has an active development plan`);
    const data: Record<string, any> = {
      employeeId: e.id,
      employeeCode: e.employeeCode,
      employeeName: nameOf(e),
      currentRole: e.designation?.title ?? '',
      department: e.department?.name ?? '',
      targetRole: dto.targetRole?.trim() ?? '',
      startDate: day(dto.startDate),
      targetDate: day(dto.targetDate),
      budget: dto.budget ?? 0,
      objectives: (dto.objectives ?? []).map((o) => o.trim()).filter(Boolean),
      skillGaps: dto.skillGaps ?? [],
      activities: [],
      createdBy: actorName(),
      ...(await this.mentorFields(dto.mentorEmployeeId, e.id)),
      ...(await this.successionFields(dto.successionPlanId)),
    };
    if (dto.targetRole?.trim()) data.targetRole = dto.targetRole.trim();
    const row = this.repo.create({
      companyId,
      recordType: RECORD_TYPE,
      title: `IDP - ${data.employeeName}`,
      status: 'active',
      data,
    });
    return planView(await this.repo.save(row));
  }

  async update(id: string, dto: UpdateDevelopmentPlanDto) {
    const current = await this.load(id);
    this.assertOpen(current);
    const employeeId = String(current.data?.employeeId ?? '');
    const patch: Record<string, any> = {
      ...(dto.mentorEmployeeId ? await this.mentorFields(dto.mentorEmployeeId, employeeId) : {}),
      ...(dto.successionPlanId ? await this.successionFields(dto.successionPlanId) : {}),
    };
    if (dto.targetRole !== undefined) patch.targetRole = dto.targetRole.trim();
    if (dto.startDate) patch.startDate = day(dto.startDate);
    if (dto.targetDate) patch.targetDate = day(dto.targetDate);
    if (dto.budget !== undefined) patch.budget = dto.budget;
    if (dto.objectives) patch.objectives = dto.objectives.map((o) => o.trim()).filter(Boolean);
    if (dto.skillGaps) patch.skillGaps = dto.skillGaps;
    return this.mutate(id, (row) => {
      this.assertOpen(row);
      const next = { ...(row.data ?? {}), ...patch };
      DevelopmentPlanService.checkDates(next.startDate, next.targetDate);
      row.data = next;
    });
  }

  async addActivity(id: string, dto: AddActivityDto) {
    DevelopmentPlanService.checkDates(dto.startDate, dto.endDate);
    return this.mutate(id, (row) => {
      this.assertOpen(row);
      const activities = activitiesOf(row.data ?? {});
      if (activities.length >= 50)
        throw new BadRequestException('A plan can hold at most 50 activities');
      activities.push({
        id: randomUUID(),
        title: dto.title.trim(),
        type: dto.type as any,
        status: 'planned',
        startDate: day(dto.startDate) ?? null,
        endDate: day(dto.endDate) ?? null,
        cost: dto.cost ?? 0,
        notes: dto.notes?.trim() || undefined,
        host: dto.host?.trim() || undefined,
        mentorName: dto.type === 'mentoring' ? row.data?.mentorName || undefined : undefined,
        completedAt: null,
      });
      row.data = { ...(row.data ?? {}), activities };
    });
  }

  async updateActivity(id: string, activityId: string, dto: UpdateActivityDto) {
    return this.mutate(id, (row) => {
      this.assertOpen(row);
      const activities = activitiesOf(row.data ?? {});
      const a = activities.find((x) => x.id === activityId);
      if (!a) throw new NotFoundException('Activity not found');
      if (dto.title !== undefined) a.title = dto.title.trim();
      if (dto.startDate) a.startDate = day(dto.startDate)!;
      if (dto.endDate) a.endDate = day(dto.endDate)!;
      DevelopmentPlanService.checkDates(a.startDate ?? undefined, a.endDate ?? undefined);
      if (dto.cost !== undefined) a.cost = dto.cost;
      if (dto.notes !== undefined) a.notes = dto.notes.trim() || undefined;
      if (dto.host !== undefined) a.host = dto.host.trim() || undefined;
      if (dto.status && dto.status !== a.status) {
        a.status = dto.status as any;
        a.completedAt = a.status === 'completed' ? new Date().toISOString() : null;
      }
      row.data = { ...(row.data ?? {}), activities };
    });
  }

  async close(id: string, dto: ClosePlanDto) {
    return this.mutate(id, (row) => {
      this.assertOpen(row);
      if (dto.outcome === 'completed') {
        const open = activitiesOf(row.data ?? {}).filter(
          (a) => a.status === 'planned' || a.status === 'in_progress',
        );
        if (open.length)
          throw new BadRequestException(
            `${open.length} activit${open.length === 1 ? 'y is' : 'ies are'} still open: complete or cancel them first`,
          );
      }
      row.status = dto.outcome;
      row.data = {
        ...(row.data ?? {}),
        closedAt: new Date().toISOString(),
        closedBy: actorName(),
        closeNote: dto.note?.trim() ?? '',
      };
    });
  }

  /** GET hr/development-plans/readiness: every successor named on a succession plan. */
  async readiness() {
    const companyId = this.companyId();
    const [all, talent] = await Promise.all([
      this.repo.find({ where: { companyId } }),
      this.succession.talent(companyId),
    ]);
    const idps = all.filter((r) => r.recordType === RECORD_TYPE).map((r) => planView(r));
    const inputs = positionRows(all).flatMap((p) =>
      p.successors.map((s) => ({
        planId: p.id,
        positionTitle: p.positionTitle,
        department: p.department,
        criticality: p.criticality,
        successor: s,
        developmentNeeds: p.developmentNeeds,
      })),
    );
    return readinessRows(inputs, idps, talent as any);
  }
}
