import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PmCrateEntity } from '../entities/pm-crate.entity';
import { companyOr } from '../../../common/tenancy/tenant-context';

@Injectable()
export class PmCratesService {
  constructor(
    @InjectRepository(PmCrateEntity)
    private readonly repo: Repository<PmCrateEntity>,
  ) {}

  async findAll(companyId = companyOr(undefined, 'default'), status?: string): Promise<PmCrateEntity[]> {
    const where: any = { companyId };
    if (status) where.status = status;
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<PmCrateEntity> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Crate ${id} not found`);
    return row;
  }

  async create(data: Partial<PmCrateEntity>): Promise<PmCrateEntity> {
    const row = this.repo.create({ companyId: companyOr(undefined, 'default'), ...data });
    return this.repo.save(row);
  }

  async update(id: string, data: Partial<PmCrateEntity>): Promise<PmCrateEntity> {
    const row = await this.findOne(id);
    const { id: _id, createdAt, updatedAt, ...rest } = data as any;
    Object.assign(row, rest);
    return this.repo.save(row);
  }

  async remove(id: string): Promise<void> {
    const result = await this.repo.delete(id);
    if (result.affected === 0) throw new NotFoundException(`Crate ${id} not found`);
  }
}
