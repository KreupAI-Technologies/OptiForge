import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PmSiteSurveyEntity } from '../entities/pm-site-survey.entity';
import { companyOr } from '../../../common/tenancy/tenant-context';
import { nextDocumentNumber } from '../../../common/numbering';

@Injectable()
export class PmSiteSurveysService {
  constructor(
    @InjectRepository(PmSiteSurveyEntity)
    private readonly repo: Repository<PmSiteSurveyEntity>,
  ) {}

  async findAll(
    companyId = companyOr(undefined, 'default'),
    status?: string,
    projectId?: string,
  ): Promise<PmSiteSurveyEntity[]> {
    const where: any = { companyId };
    if (status) where.status = status;
    if (projectId) where.projectId = projectId;
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<PmSiteSurveyEntity> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Site survey ${id} not found`);
    return row;
  }

  async create(data: Partial<PmSiteSurveyEntity>): Promise<PmSiteSurveyEntity> {
    const companyId = companyOr(undefined, 'default');
    const row = this.repo.create({ companyId, ...data });
    if (!row.surveyNumber) {
      row.surveyNumber = await nextDocumentNumber(this.repo, 'surveyNumber', {
        prefix: 'SV-',
        width: 5,
        companyId,
      });
    }
    return this.repo.save(row);
  }

  async update(id: string, data: Partial<PmSiteSurveyEntity>): Promise<PmSiteSurveyEntity> {
    const row = await this.findOne(id);
    const { id: _id, createdAt, updatedAt, ...rest } = data as any;
    Object.assign(row, rest);
    return this.repo.save(row);
  }

  async remove(id: string): Promise<void> {
    const result = await this.repo.delete(id);
    if (result.affected === 0) throw new NotFoundException(`Site survey ${id} not found`);
  }
}
