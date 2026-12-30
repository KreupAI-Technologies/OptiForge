import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DowntimeRecord, DowntimeStatus, DowntimeType } from '../entities/downtime-record.entity';
import { nextDocumentNumber } from '../../../common/numbering';

/** What the Resolve dialog records when a stoppage ends. */
export interface DowntimeOutcome {
  endTime?: string;
  resolutionDescription?: string;
  actionsTaken?: string;
  productionLoss?: number;
  costImpact?: number;
}

@Injectable()
export class DowntimeRecordService {
  constructor(
    @InjectRepository(DowntimeRecord)
    private readonly downtimeRecordRepository: Repository<DowntimeRecord>,
  ) {}

  async create(createDto: Partial<DowntimeRecord>): Promise<DowntimeRecord> {
    const downtimeNumber =
      createDto.downtimeNumber ||
      (await nextDocumentNumber(this.downtimeRecordRepository, 'downtimeNumber', {
        format: (n) => `DT-${new Date().getFullYear()}-${String(n).padStart(5, '0')}`,
      }));
    const record = this.downtimeRecordRepository.create({ ...createDto, downtimeNumber });
    return this.downtimeRecordRepository.save(record);
  }

  async findAll(filters?: {
    companyId?: string;
    status?: DowntimeStatus;
    downtimeType?: DowntimeType;
    equipmentId?: string;
    workOrderId?: string;
  }): Promise<DowntimeRecord[]> {
    const query = this.downtimeRecordRepository.createQueryBuilder('record');

    if (filters?.companyId) {
      query.andWhere('record.companyId = :companyId', { companyId: filters.companyId });
    }

    if (filters?.status) {
      query.andWhere('record.status = :status', { status: filters.status });
    }

    if (filters?.downtimeType) {
      query.andWhere('record.downtimeType = :downtimeType', { downtimeType: filters.downtimeType });
    }

    if (filters?.equipmentId) {
      // The record keeps the machine as machineId.
      query.andWhere('record.machineId = :equipmentId', { equipmentId: filters.equipmentId });
    }

    if (filters?.workOrderId) {
      query.andWhere('record.workOrderId = :workOrderId', { workOrderId: filters.workOrderId });
    }

    query.orderBy('record.startTime', 'DESC');
    return query.getMany();
  }

  async findOne(id: string): Promise<DowntimeRecord> {
    const record = await this.downtimeRecordRepository.findOne({ where: { id } });
    if (!record) {
      throw new NotFoundException(`Downtime Record with ID ${id} not found`);
    }
    return record;
  }

  async update(id: string, updateDto: Partial<DowntimeRecord>): Promise<DowntimeRecord> {
    const record = await this.findOne(id);
    Object.assign(record, updateDto);
    return this.downtimeRecordRepository.save(record);
  }

  async remove(id: string): Promise<void> {
    const record = await this.findOne(id);
    await this.downtimeRecordRepository.remove(record);
  }

  async endDowntime(
    id: string,
    endedBy: string,
    outcome: DowntimeOutcome = {},
  ): Promise<DowntimeRecord> {
    const record = await this.findOne(id);
    const endTime = outcome.endTime ? new Date(outcome.endTime) : new Date();
    if (Number.isNaN(endTime.getTime()) || endTime < new Date(record.startTime)) {
      throw new BadRequestException('The end time must be after the start of the downtime');
    }
    record.endTime = endTime;
    if (outcome.resolutionDescription) record.rootCause = outcome.resolutionDescription;
    if (outcome.actionsTaken) record.correctiveAction = outcome.actionsTaken;
    const lost = Number(outcome.productionLoss) || 0;
    const cost = Number(outcome.costImpact) || 0;
    if (lost || cost) {
      record.impactAssessment = {
        ...(record.impactAssessment as object),
        lostProductionQuantity: lost,
        totalCost: cost,
      } as DowntimeRecord['impactAssessment'];
    }
    record.status = 'resolved';

    const duration =
      (record.endTime.getTime() - new Date(record.startTime).getTime()) / (1000 * 60);
    record.durationMinutes = duration;

    return this.downtimeRecordRepository.save(record);
  }

  async getAnalytics(companyId: string, startDate: Date, endDate: Date): Promise<any> {
    const records = await this.downtimeRecordRepository
      .createQueryBuilder('record')
      .where('record.companyId = :companyId', { companyId })
      .andWhere('record.startTime >= :startDate', { startDate })
      .andWhere('record.startTime <= :endDate', { endDate })
      .getMany();

    const totalDowntime = records.reduce((sum, r) => sum + (r.durationMinutes || 0), 0);
    const plannedDowntime = records
      .filter((r) => r.downtimeType === 'planned')
      .reduce((sum, r) => sum + (r.durationMinutes || 0), 0);
    const unplannedDowntime = records
      .filter((r) => r.downtimeType === 'unplanned')
      .reduce((sum, r) => sum + (r.durationMinutes || 0), 0);

    const categorySummary = records.reduce(
      (acc, r) => {
        const category = r.category || 'Unknown';
        acc[category] = (acc[category] || 0) + (r.durationMinutes || 0);
        return acc;
      },
      {} as Record<string, number>,
    );

    return {
      totalDowntimeMinutes: totalDowntime,
      plannedDowntimeMinutes: plannedDowntime,
      unplannedDowntimeMinutes: unplannedDowntime,
      totalIncidents: records.length,
      categorySummary,
      averageDowntime: records.length > 0 ? totalDowntime / records.length : 0,
    };
  }
}
