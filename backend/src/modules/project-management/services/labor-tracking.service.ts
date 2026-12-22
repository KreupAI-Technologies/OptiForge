import { isUUID } from 'class-validator';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { LaborEntryEntity } from '../entities/labor-entry.entity';
import { Project } from '../../project/entities/project.entity';
import { actorOr, companyOr } from '../../../common/tenancy/tenant-context';
import { laborEntryProblems, laborRowFields, laborTotals } from './labor-calc';

/** Fields a user may set; totals, status and approval fields are the server's. */
const EDITABLE = [
  'date',
  'projectId',
  'workPackage',
  'laborCategory',
  'workersDeployed',
  'hoursWorked',
  'overtimeHours',
  'plannedManhours',
  'hourlyRate',
  'overtimeRate',
  'workDescription',
  'shift',
  'supervisor',
  'remarks',
] as const;
const NUMERIC = new Set([
  'workersDeployed',
  'hoursWorked',
  'overtimeHours',
  'plannedManhours',
  'hourlyRate',
  'overtimeRate',
]);

export const MAX_LABOR_IMPORT_ROWS = 500;

@Injectable()
export class LaborTrackingService {
  constructor(
    @InjectRepository(LaborEntryEntity)
    private readonly repo: Repository<LaborEntryEntity>,
    @InjectRepository(Project)
    private readonly projects: Repository<Project>,
  ) {}

  async findAll(
    companyId = companyOr(undefined, 'default'),
    laborCategory?: string,
  ): Promise<LaborEntryEntity[]> {
    const where: any = { companyId };
    if (laborCategory) where.laborCategory = laborCategory;
    return this.repo.find({ where, order: { date: 'DESC', createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<LaborEntryEntity> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Labor entry ${id} not found`);
    return row;
  }

  async create(data: Partial<LaborEntryEntity>): Promise<LaborEntryEntity> {
    const fields = this.editable(data);
    const project = await this.project(fields.projectId);
    this.assertValid({ ...fields, projectId: project?.id });
    const row = this.repo.create({
      companyId: companyOr(undefined, 'default'),
      laborCategory: 'Skilled',
      shift: 'Day',
      ...fields,
      projectId: project!.id,
      projectName: project!.name,
      status: 'pending',
      createdBy: actorOr(undefined),
    });
    Object.assign(row, laborTotals(row));
    return this.repo.save(row);
  }

  /** Approved entries are final; editing a rejected one sends it back for approval. */
  async update(id: string, data: Partial<LaborEntryEntity>): Promise<LaborEntryEntity> {
    const row = await this.findOne(id);
    if (row.status === 'approved') {
      throw new BadRequestException('Approved labour entries cannot be changed');
    }
    const fields = this.editable(data);
    const merged = { ...row, ...fields } as LaborEntryEntity;
    const project = fields.projectId !== undefined ? await this.project(fields.projectId) : null;
    if (project) {
      merged.projectId = project.id;
      merged.projectName = project.name;
    }
    this.assertValid(merged as unknown as Record<string, unknown>);
    Object.assign(row, merged, laborTotals(merged), {
      status: 'pending',
      rejectedBy: null,
      rejectedAt: null,
      decisionNotes: row.status === 'rejected' ? null : row.decisionNotes,
    });
    return this.repo.save(row);
  }

  /** Approver is the signed-in user; the SoD subscriber refuses the entry's own author. */
  async approve(id: string, notes?: string): Promise<LaborEntryEntity> {
    const row = await this.pending(id);
    row.status = 'approved';
    row.approvedBy = actorOr(undefined);
    row.approvedAt = new Date();
    row.decisionNotes = notes?.trim() || null;
    return this.repo.save(row);
  }

  async reject(id: string, reason: string): Promise<LaborEntryEntity> {
    if (!reason?.trim()) throw new BadRequestException('A reason is required to reject hours');
    const row = await this.pending(id);
    row.status = 'rejected';
    row.rejectedBy = actorOr(undefined);
    row.rejectedAt = new Date();
    row.decisionNotes = reason.trim();
    return this.repo.save(row);
  }

  async remove(id: string): Promise<void> {
    const row = await this.findOne(id);
    if (row.status === 'approved') {
      throw new BadRequestException('Approved labour entries cannot be deleted');
    }
    await this.repo.delete(row.id);
  }

  /**
   * Spreadsheet import: every row is checked first and nothing is saved unless
   * all rows are valid. `project` may be the project id, code or name.
   */
  async importRows(rows: Record<string, unknown>[]): Promise<{ created: number }> {
    if (!Array.isArray(rows) || rows.length === 0)
      throw new BadRequestException('The file has no rows');
    if (rows.length > MAX_LABOR_IMPORT_ROWS) {
      throw new BadRequestException(`Import at most ${MAX_LABOR_IMPORT_ROWS} rows at a time`);
    }
    const all = await this.projects.find();
    const byKey = new Map<string, Project>();
    for (const p of all) {
      for (const key of [p.id, p.projectCode, p.name]) {
        if (key) byKey.set(String(key).trim().toLowerCase(), p);
      }
    }
    const errors: Array<{ row: number; problems: string[] }> = [];
    const prepared: Array<Record<string, unknown>> = [];
    rows.forEach((raw, i) => {
      const f: Record<string, unknown> = laborRowFields(raw ?? {});
      const label = f.project ? String(f.project) : '';
      const project = label ? byKey.get(label.toLowerCase()) : undefined;
      delete f.project;
      f.projectId = project?.id ?? '';
      for (const k of NUMERIC) if (f[k] !== undefined) f[k] = Number(f[k]);
      const problems = laborEntryProblems(f).map((p) =>
        p === 'project is required' && label ? `project "${label}" not found` : p,
      );
      if (problems.length)
        errors.push({ row: i + 2, problems }); // +2: header is row 1
      else prepared.push({ ...f, projectName: project!.name });
    });
    if (errors.length) {
      throw new BadRequestException({
        message: `${errors.length} row(s) have problems; nothing was imported`,
        errors,
      });
    }
    const companyId = companyOr(undefined, 'default');
    const createdBy = actorOr(undefined);
    await this.repo.manager.transaction(async (m) => {
      for (const f of prepared) {
        const row = m.create(LaborEntryEntity, {
          companyId,
          laborCategory: 'Skilled',
          shift: 'Day',
          ...f,
          status: 'pending',
          createdBy,
        } as Partial<LaborEntryEntity>);
        Object.assign(row, laborTotals(row));
        await m.save(row);
      }
    });
    return { created: prepared.length };
  }

  private async pending(id: string): Promise<LaborEntryEntity> {
    const row = await this.findOne(id);
    if (row.status !== 'pending') {
      throw new BadRequestException(`This entry is already ${row.status}`);
    }
    return row;
  }

  private editable(data: Partial<LaborEntryEntity>): Partial<LaborEntryEntity> {
    const out: Record<string, unknown> = {};
    for (const k of EDITABLE) {
      const v = (data as Record<string, unknown>)[k];
      if (v === undefined) continue;
      out[k] = NUMERIC.has(k) ? Number(v) : v;
    }
    return out as Partial<LaborEntryEntity>;
  }

  private async project(id?: string | null): Promise<Project | null> {
    if (!id) return null;
    // Imported and older entries carry the project code instead of the id.
    const project = await this.projects.findOne({
      where: isUUID(id) ? { id } : { projectCode: id },
    });
    if (!project) throw new BadRequestException('Project not found');
    return project;
  }

  private assertValid(e: Record<string, unknown>): void {
    const problems = laborEntryProblems(e);
    if (problems.length) throw new BadRequestException(problems);
  }
}
