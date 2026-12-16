import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PayrollReport } from '../entities/payroll-report.entity';
import { companyOr } from '../../../common/tenancy/tenant-context';

@Injectable()
export class PayrollReportService {
  constructor(
    @InjectRepository(PayrollReport)
    private readonly repo: Repository<PayrollReport>,
  ) {}

  async findAll(filters?: {
    companyId?: string;
    category?: string;
    period?: string;
    department?: string;
    search?: string;
  }): Promise<PayrollReport[]> {
    const qb = this.repo
      .createQueryBuilder('row')
      .where('row.companyId = :companyId', {
        companyId: companyOr(filters?.companyId, 'company-1'),
      })
      .orderBy('row.createdAt', 'DESC');

    if (filters?.category) {
      qb.andWhere('row.category = :category', { category: filters.category });
    }
    if (filters?.period) {
      qb.andWhere('row.period = :period', { period: filters.period });
    }
    if (filters?.department) {
      qb.andWhere('row.department = :department', {
        department: filters.department,
      });
    }
    if (filters?.search) {
      qb.andWhere(
        '(LOWER(row.employeeName) LIKE :search OR LOWER(row.employeeCode) LIKE :search)',
        { search: `%${filters.search.toLowerCase()}%` },
      );
    }
    return qb.getMany();
  }

  async findOne(id: string): Promise<PayrollReport> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) throw new NotFoundException(`Payroll report ${id} not found`);
    return entity;
  }

  async create(
    data: Partial<PayrollReport> & { companyId?: string },
  ): Promise<PayrollReport> {
    const entity = this.repo.create({
      ...data,
      companyId: companyOr(data.companyId, 'company-1'),
    });
    return this.repo.save(entity);
  }

  async update(
    id: string,
    data: Partial<PayrollReport>,
  ): Promise<PayrollReport> {
    const entity = await this.findOne(id);
    Object.assign(entity, data);
    return this.repo.save(entity);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    await this.repo.remove(entity);
  }
}
