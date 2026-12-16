import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OffboardingTask } from '../entities/offboarding-task.entity';
import { companyOr } from '../../../common/tenancy/tenant-context';

@Injectable()
export class OffboardingTaskService {
  constructor(
    @InjectRepository(OffboardingTask)
    private readonly repo: Repository<OffboardingTask>,
  ) {}

  async findAll(filters?: {
    companyId?: string;
    feature?: string;
    status?: string;
    department?: string;
    search?: string;
  }): Promise<OffboardingTask[]> {
    const qb = this.repo
      .createQueryBuilder('task')
      .orderBy('task.createdAt', 'DESC');

    qb.where('task.companyId = :companyId', {
      companyId: companyOr(filters?.companyId, 'company-1'),
    });

    if (filters?.feature) {
      qb.andWhere('task.feature = :feature', { feature: filters.feature });
    }
    if (filters?.status) {
      qb.andWhere('task.status = :status', { status: filters.status });
    }
    if (filters?.department) {
      qb.andWhere('task.department = :department', {
        department: filters.department,
      });
    }
    if (filters?.search) {
      qb.andWhere(
        '(LOWER(task.employeeName) LIKE :search OR LOWER(task.employeeCode) LIKE :search OR LOWER(task.designation) LIKE :search)',
        { search: `%${filters.search.toLowerCase()}%` },
      );
    }

    return qb.getMany();
  }

  async findOne(id: string): Promise<OffboardingTask> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) throw new NotFoundException(`Offboarding task ${id} not found`);
    return entity;
  }

  async create(
    data: Partial<OffboardingTask> & { companyId?: string },
  ): Promise<OffboardingTask> {
    const entity = this.repo.create({
      ...data,
      companyId: companyOr(data.companyId, 'company-1'),
    });
    return this.repo.save(entity);
  }

  async update(
    id: string,
    data: Partial<OffboardingTask>,
  ): Promise<OffboardingTask> {
    const entity = await this.findOne(id);
    Object.assign(entity, data);
    return this.repo.save(entity);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    await this.repo.remove(entity);
  }
}
