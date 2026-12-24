import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SystemHealthCheck, HealthCheckStatus } from '../entities/system-health-check.entity';

@Injectable()
export class SystemHealthCheckService {
  constructor(
    @InjectRepository(SystemHealthCheck)
    private readonly systemHealthCheckRepository: Repository<SystemHealthCheck>,
  ) {}

  async create(createDto: Partial<SystemHealthCheck>): Promise<SystemHealthCheck> {
    const healthCheck = this.systemHealthCheckRepository.create(createDto);
    return this.systemHealthCheckRepository.save(healthCheck);
  }

  async findAll(filters?: {
    companyId?: string;
    overallStatus?: HealthCheckStatus;
  }): Promise<SystemHealthCheck[]> {
    const query = this.systemHealthCheckRepository.createQueryBuilder('check');

    if (filters?.companyId) {
      query.andWhere('check.companyId = :companyId', { companyId: filters.companyId });
    }

    if (filters?.overallStatus) {
      query.andWhere('check.overallStatus = :overallStatus', {
        overallStatus: filters.overallStatus,
      });
    }

    query.orderBy('check.checkTimestamp', 'DESC');
    return query.getMany();
  }

  async findOne(id: string): Promise<SystemHealthCheck> {
    const healthCheck = await this.systemHealthCheckRepository.findOne({ where: { id } });
    if (!healthCheck) {
      throw new NotFoundException(`System Health Check with ID ${id} not found`);
    }
    return healthCheck;
  }

  async getLatest(companyId: string): Promise<SystemHealthCheck | null> {
    return this.systemHealthCheckRepository.findOne({
      where: { companyId },
      order: { checkTimestamp: 'DESC' },
    });
  }

  async getHealthTrend(companyId: string, days: number = 7): Promise<any> {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const checks = await this.systemHealthCheckRepository
      .createQueryBuilder('check')
      .where('check.companyId = :companyId', { companyId })
      .andWhere('check.checkTimestamp >= :startDate', { startDate })
      .orderBy('check.checkTimestamp', 'ASC')
      .getMany();

    return {
      periodDays: days,
      checkCount: checks.length,
      avgHealthScore:
        checks.length > 0
          ? checks.reduce((sum, c) => sum + c.overallHealthScore, 0) / checks.length
          : 0,
      dataPoints: checks.map((c) => ({
        timestamp: c.checkTimestamp,
        healthScore: c.overallHealthScore,
        status: c.overallStatus,
        issuesDetected: c.issuesDetected,
      })),
    };
  }
}
