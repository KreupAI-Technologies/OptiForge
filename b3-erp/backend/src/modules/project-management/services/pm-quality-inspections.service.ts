import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PmQualityInspectionEntity } from '../entities/pm-quality-inspection.entity';
import { SiteIssueEntity } from '../entities/site-issue.entity';
import { companyOr, TenantContext } from '../../../common/tenancy/tenant-context';
import { nextDocumentNumber } from '../../../common/numbering/document-sequence';

type ChecklistRow = { result?: string };

/** Pass / fail / NA / pending counts from a checklist array. */
function tally(checklist: unknown) {
  const rows: ChecklistRow[] = Array.isArray(checklist) ? checklist : [];
  const count = (r: string) => rows.filter((x) => (x?.result ?? 'Pending') === r).length;
  return {
    totalCheckPoints: rows.length,
    passed: count('Pass'),
    failed: count('Fail'),
    notApplicable: count('NA'),
    pending: count('Pending'),
  };
}

@Injectable()
export class PmQualityInspectionsService {
  constructor(
    @InjectRepository(PmQualityInspectionEntity)
    private readonly repo: Repository<PmQualityInspectionEntity>,
    @Optional()
    @InjectRepository(SiteIssueEntity)
    private readonly issues?: Repository<SiteIssueEntity>,
  ) {}

  private actor(): string {
    const c = TenantContext.current();
    return c?.username ?? c?.userId ?? 'system';
  }

  /**
   * A failed checkpoint needs a corrective action: it is raised as an open site
   * issue on the inspection's project (so it shows in issue tracking and blocks
   * project closure until resolved) and counted as a defect on the inspection.
   */
  async addCorrectiveAction(
    id: string,
    dto: { description: string; responsibleParty?: string; targetDate?: string; severity?: string },
  ): Promise<{ inspection: PmQualityInspectionEntity; issue: SiteIssueEntity }> {
    if (!this.issues) throw new BadRequestException('Issue tracking is not available');
    const row = await this.findOne(id);
    if (!row.projectId)
      throw new BadRequestException('The inspection has no project to raise the action on.');
    const issueNumber = await nextDocumentNumber(this.issues, 'issueNumber', {
      prefix: `SI-${new Date().getFullYear()}-`,
      width: 4,
    });
    const issue = await this.issues.save(
      this.issues.create({
        issueNumber,
        projectId: row.projectId,
        projectName: row.projectName,
        issueTitle: `Corrective action: ${row.inspectionNumber ?? 'inspection'}`,
        issueType: 'Quality',
        severity: dto.severity ?? 'Medium',
        priority: dto.severity === 'Critical' ? 'High' : 'Medium',
        reportedDate: new Date().toISOString().slice(0, 10),
        reportedBy: this.actor(),
        reportedByRole: 'QC Inspector',
        description: dto.description,
        assignedTo: dto.responsibleParty,
        targetDate: dto.targetDate,
        status: 'Open',
      } as Partial<SiteIssueEntity>),
    );
    row.defects = (row.defects ?? 0) + 1;
    row.remarks = [row.remarks, `CA ${issue.issueNumber}: ${dto.description}`]
      .filter(Boolean)
      .join('\n');
    return { inspection: await this.repo.save(row), issue };
  }

  async findAll(
    companyId = companyOr(undefined, 'default'),
    status?: string,
    projectId?: string,
  ): Promise<PmQualityInspectionEntity[]> {
    const where: any = { companyId };
    if (status) where.overallStatus = status;
    if (projectId) where.projectId = projectId;
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<PmQualityInspectionEntity> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Quality inspection ${id} not found`);
    return row;
  }

  async create(data: Partial<PmQualityInspectionEntity>): Promise<PmQualityInspectionEntity> {
    const inspectionNumber =
      data.inspectionNumber ||
      (await nextDocumentNumber(this.repo, 'inspectionNumber', {
        prefix: `QI-${new Date().getFullYear()}-`,
        width: 4,
      }));
    const row = this.repo.create({
      companyId: companyOr(undefined, 'default'),
      overallStatus: 'Pending',
      inspectionDate: new Date().toISOString().slice(0, 10),
      inspectorName: this.actor(),
      ...data,
      inspectionNumber,
      ...(data.checklist !== undefined ? tally(data.checklist) : {}),
    });
    return this.repo.save(row);
  }

  async update(
    id: string,
    data: Partial<PmQualityInspectionEntity>,
  ): Promise<PmQualityInspectionEntity> {
    const row = await this.findOne(id);
    const { id: _id, createdAt, updatedAt, ...rest } = data as any;
    Object.assign(row, rest);
    if (rest.checklist !== undefined) Object.assign(row, tally(rest.checklist));
    return this.repo.save(row);
  }

  async remove(id: string): Promise<void> {
    const result = await this.repo.delete(id);
    if (result.affected === 0) throw new NotFoundException(`Quality inspection ${id} not found`);
  }
}
