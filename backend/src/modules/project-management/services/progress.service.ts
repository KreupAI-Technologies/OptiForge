import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ProgressEntryEntity } from '../entities/progress-entry.entity';
import { PmProgressKpiEntity } from '../entities/pm-progress-kpi.entity';
import { companyOr, TenantContext } from '../../../common/tenancy/tenant-context';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';
import { ProgressKpiDto } from '../dto/progress.dto';

const actor = () =>
  TenantContext.current()?.username ?? TenantContext.current()?.userId ?? 'system';

/**
 * Daily progress entries: Draft -> Submitted -> Approved (by someone other
 * than the submitter) or returned to Draft with review notes. Approved
 * entries are locked. KPI targets are stored per company (or project).
 */
@Injectable()
export class ProgressService {
  constructor(
    @InjectRepository(ProgressEntryEntity)
    private readonly repo: Repository<ProgressEntryEntity>,
    @InjectRepository(PmProgressKpiEntity)
    private readonly kpis: Repository<PmProgressKpiEntity>,
  ) {}

  async findAll(
    companyId = companyOr(undefined, 'default'),
    status?: string,
  ): Promise<ProgressEntryEntity[]> {
    const where: any = { companyId: companyOr(companyId, 'default') };
    if (status) where.status = status;
    return this.repo.find({ where, order: { date: 'DESC', createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<ProgressEntryEntity> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Progress entry ${id} not found`);
    return row;
  }

  /** Workflow fields only change through submit / approve / return. */
  private strip(data: Partial<ProgressEntryEntity>) {
    const {
      id: _id,
      createdAt: _c,
      updatedAt: _u,
      companyId: _co,
      status: _s,
      submittedBy: _sb,
      submittedAt: _sa,
      approvedBy: _ab,
      approvedAt: _aa,
      reviewNotes: _rn,
      ...rest
    } = data as any;
    if (rest.completionPercent !== undefined) {
      const p = Number(rest.completionPercent);
      if (!Number.isFinite(p) || p < 0 || p > 100)
        throw new BadRequestException('completionPercent must be 0-100');
    }
    return rest as Partial<ProgressEntryEntity>;
  }

  async create(data: Partial<ProgressEntryEntity>): Promise<ProgressEntryEntity> {
    const row = this.repo.create({
      ...this.strip(data),
      companyId: companyOr(undefined, 'default'),
      reportedBy: data.reportedBy || actor(),
      status: 'Draft',
    });
    return this.repo.save(row);
  }

  async update(id: string, data: Partial<ProgressEntryEntity>): Promise<ProgressEntryEntity> {
    const row = await this.findOne(id);
    if (row.status === 'Approved')
      throw new BadRequestException('An approved progress entry cannot be changed');
    Object.assign(row, this.strip(data));
    return this.repo.save(row);
  }

  async submit(id: string): Promise<ProgressEntryEntity> {
    const row = await this.findOne(id);
    if (row.status !== 'Draft')
      throw new BadRequestException(`Only a draft can be submitted (this one is ${row.status})`);
    Object.assign(row, { status: 'Submitted', submittedBy: actor(), submittedAt: new Date() });
    return this.repo.save(row);
  }

  async approve(id: string, notes?: string): Promise<ProgressEntryEntity> {
    const row = await this.findOne(id);
    if (row.status !== 'Submitted')
      throw new BadRequestException(
        `Only a submitted entry can be approved (this one is ${row.status})`,
      );
    assertNotOwnRecord({ submittedBy: row.submittedBy });
    Object.assign(row, {
      status: 'Approved',
      approvedBy: actor(),
      approvedAt: new Date(),
      reviewNotes: notes ?? row.reviewNotes,
    });
    return this.repo.save(row);
  }

  /** Send a submitted entry back to its author. */
  async returnToDraft(id: string, notes?: string): Promise<ProgressEntryEntity> {
    const row = await this.findOne(id);
    if (row.status !== 'Submitted')
      throw new BadRequestException(
        `Only a submitted entry can be returned (this one is ${row.status})`,
      );
    Object.assign(row, { status: 'Draft', reviewNotes: notes ?? null });
    return this.repo.save(row);
  }

  async remove(id: string): Promise<void> {
    const row = await this.findOne(id);
    if (row.status === 'Approved')
      throw new BadRequestException('An approved progress entry cannot be deleted');
    await this.repo.remove(row);
  }

  async getKpis(projectId?: string) {
    const companyId = companyOr(undefined, 'default');
    const row =
      (await this.kpis.findOne({ where: { companyId, projectKey: projectId || 'all' } })) ??
      (projectId ? await this.kpis.findOne({ where: { companyId, projectKey: 'all' } }) : null);
    return (
      row ?? {
        projectKey: projectId || 'all',
        targetProgress: 80,
        taskCompletion: 90,
        budgetVariance: 5,
      }
    );
  }

  async setKpis(dto: ProgressKpiDto): Promise<PmProgressKpiEntity> {
    const companyId = companyOr(undefined, 'default');
    const projectKey = dto.projectId || 'all';
    const row =
      (await this.kpis.findOne({ where: { companyId, projectKey } })) ??
      this.kpis.create({ companyId, projectKey });
    Object.assign(row, {
      targetProgress: dto.targetProgress,
      taskCompletion: dto.taskCompletion,
      budgetVariance: dto.budgetVariance,
      updatedBy: actor(),
    });
    return this.kpis.save(row);
  }
}
