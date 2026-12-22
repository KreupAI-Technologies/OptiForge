import { requireFields } from '../../../common/validation/require-fields';
import {
  assertStatusFor,
  editableStatus,
  EditableStatusMoves,
} from '../../../common/approvals/edit-status';
import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ProductionSchedule, ScheduleStatus } from '../entities/production-schedule.entity';
import { resequence } from './schedule-sequencing';

/** Status moves an edit may make; publishing goes through POST :id/publish. */
const SCHEDULE_EDIT_MOVES: EditableStatusMoves<ScheduleStatus> = {
  draft: ['cancelled'],
  published: ['draft', 'in_progress', 'cancelled'],
  in_progress: ['completed', 'cancelled'],
};

@Injectable()
export class ProductionScheduleService {
  constructor(
    @InjectRepository(ProductionSchedule)
    private readonly productionScheduleRepository: Repository<ProductionSchedule>,
  ) {}

  async create(createDto: Partial<ProductionSchedule>): Promise<ProductionSchedule> {
    requireFields(createDto, 'scheduleNumber');
    const existing = await this.productionScheduleRepository.findOne({
      where: { scheduleNumber: createDto.scheduleNumber },
    });

    if (existing) {
      throw new BadRequestException(
        `Production Schedule ${createDto.scheduleNumber} already exists`,
      );
    }

    // A new schedule starts as a draft; publish it with its action.
    const { status: _s, publishedAt: _p, ...rest } = createDto;
    const schedule = this.productionScheduleRepository.create({ ...rest, status: 'draft' });
    return this.productionScheduleRepository.save(schedule);
  }

  async findAll(filters?: {
    companyId?: string;
    status?: ScheduleStatus;
    productionLineId?: string;
  }): Promise<ProductionSchedule[]> {
    const query = this.productionScheduleRepository.createQueryBuilder('schedule');

    if (filters?.companyId) {
      query.andWhere('schedule.companyId = :companyId', { companyId: filters.companyId });
    }

    if (filters?.status) {
      query.andWhere('schedule.status = :status', { status: filters.status });
    }

    if (filters?.productionLineId) {
      query.andWhere('schedule.productionLineId = :productionLineId', {
        productionLineId: filters.productionLineId,
      });
    }

    query.orderBy('schedule.startDate', 'ASC');
    return query.getMany();
  }

  async findOne(id: string): Promise<ProductionSchedule> {
    const schedule = await this.productionScheduleRepository.findOne({ where: { id } });
    if (!schedule) {
      throw new NotFoundException(`Production Schedule with ID ${id} not found`);
    }
    return schedule;
  }

  async update(id: string, updateDto: Partial<ProductionSchedule>): Promise<ProductionSchedule> {
    const schedule = await this.findOne(id);
    if (schedule.status === 'completed' || schedule.status === 'cancelled') {
      throw new BadRequestException('Cannot modify completed or cancelled schedule');
    }
    const { status, publishedAt: _p, ...rest } = updateDto;
    const next = editableStatus(schedule.status, status, SCHEDULE_EDIT_MOVES, 'schedule');
    Object.assign(schedule, rest);
    if (next) schedule.status = next;
    return this.productionScheduleRepository.save(schedule);
  }

  async remove(id: string): Promise<void> {
    const schedule = await this.findOne(id);
    if (schedule.status !== 'draft') {
      throw new BadRequestException('Only draft schedules can be deleted');
    }
    await this.productionScheduleRepository.remove(schedule);
  }

  async publish(id: string): Promise<ProductionSchedule> {
    const schedule = await this.findOne(id);
    assertStatusFor(schedule.status, ['draft'], 'publish', 'schedule');
    schedule.status = 'published';
    schedule.publishedAt = new Date();
    return this.productionScheduleRepository.save(schedule);
  }

  /**
   * Re-sequences the schedule's items on each resource (shortest processing
   * time by default, or earliest due date) back to back from the schedule
   * start, and records the improvement in average completion time as the
   * optimization score (percent).
   */
  async optimize(id: string, rule: 'spt' | 'edd' = 'spt'): Promise<ProductionSchedule> {
    const schedule = await this.findOne(id);
    if (schedule.status === 'completed' || schedule.status === 'cancelled') {
      throw new BadRequestException(`A ${schedule.status} schedule cannot be optimized`);
    }
    const items = Array.isArray(schedule.scheduleItems) ? schedule.scheduleItems : [];
    const start = schedule.startDate ? new Date(schedule.startDate) : new Date();
    const result = resequence(items, start, rule);
    schedule.scheduleItems = result.items as ProductionSchedule['scheduleItems'];
    schedule.isOptimized = true;
    schedule.optimizationScore =
      result.before.averageCompletionHours > 0
        ? Math.round(
            ((result.before.averageCompletionHours - result.after.averageCompletionHours) /
              result.before.averageCompletionHours) *
              10000,
          ) / 100
        : 0;
    return this.productionScheduleRepository.save(schedule);
  }

  async getGanttData(id: string): Promise<any> {
    const schedule = await this.findOne(id);

    return {
      scheduleId: schedule.id,
      scheduleName: schedule.name,
      scheduleNumber: schedule.scheduleNumber,
      startDate: schedule.startDate,
      endDate: schedule.endDate,
      scheduleItems: schedule.scheduleItems || [],
      resourceAllocations: schedule.resourceAllocations || [],
    };
  }
}
