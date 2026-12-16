import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SalarySlip } from '../entities/salary-slip.entity';

/** Query keys the list may filter on (never interpolate arbitrary keys into SQL). */
const FILTERABLE = new Set(['payrollId', 'employeeId', 'employeeCode', 'month', 'year', 'status', 'department']);

@Injectable()
export class SalarySlipService {
  constructor(
    @InjectRepository(SalarySlip)
    private readonly repository: Repository<SalarySlip>,
  ) {}

  async create(createDto: any): Promise<any> {
    const entity = this.repository.create(createDto);
    return await this.repository.save(entity);
  }

  async findAll(filters?: any): Promise<any[]> {
    const query = this.repository.createQueryBuilder('entity');
    
    if (filters) {
      Object.keys(filters).forEach(key => {
        if (FILTERABLE.has(key) && filters[key]) {
          query.andWhere(`entity.${key} = :${key}`, { [key]: filters[key] });
        }
      });
    }
    
    query.orderBy('entity.year', 'DESC').addOrderBy('entity.month', 'DESC').addOrderBy('entity.employeeName', 'ASC');
    return await query.getMany();
  }

  async findOne(id: string): Promise<any> {
    const entity = await this.repository.findOne({ where: { id } });
    if (!entity) {
      throw new NotFoundException(`SalarySlip with ID ${id} not found`);
    }
    return entity;
  }

  async update(id: string, updateDto: any): Promise<any> {
    const entity = await this.findOne(id);
    Object.assign(entity, updateDto);
    return await this.repository.save(entity);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    await this.repository.remove(entity);
  }
}
