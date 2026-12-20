import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SystemMonitor } from '../entities/system-monitor.entity';

@Injectable()
export class SystemMonitorService {
  constructor(
    @InjectRepository(SystemMonitor)
    private readonly repository: Repository<SystemMonitor>,
  ) {}

  async findAll(filters?: {
    companyId?: string;
    kind?: string;
    status?: string;
    severity?: string;
    category?: string;
  }): Promise<SystemMonitor[]> {
    const where: Record<string, any> = {};
    if (filters?.companyId) where.companyId = filters.companyId;
    if (filters?.kind && filters.kind !== 'all') where.kind = filters.kind;
    if (filters?.status && filters.status !== 'all')
      where.status = filters.status;
    if (filters?.severity && filters.severity !== 'all')
      where.severity = filters.severity;
    if (filters?.category && filters.category !== 'all')
      where.category = filters.category;
    return this.repository.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<SystemMonitor> {
    const record = await this.repository.findOne({ where: { id } });
    if (!record) throw new NotFoundException(`Monitor record ${id} not found`);
    return record;
  }

  async create(data: Partial<SystemMonitor>): Promise<SystemMonitor> {
    return this.repository.save(this.repository.create(data));
  }

  async update(
    id: string,
    data: Partial<SystemMonitor>,
  ): Promise<SystemMonitor> {
    const record = await this.findOne(id);
    Object.assign(record, data);
    return this.repository.save(record);
  }

  async remove(id: string): Promise<void> {
    const record = await this.findOne(id);
    await this.repository.remove(record);
  }
}
