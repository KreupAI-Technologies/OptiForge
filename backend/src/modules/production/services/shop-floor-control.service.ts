import { nextDocumentNumber } from '../../../common/numbering';
import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ShopFloorControl, ShopFloorStatus } from '../entities/shop-floor-control.entity';
import {
  CreateShopFloorControlDto,
  UpdateShopFloorControlDto,
  ShopFloorControlResponseDto,
} from '../dto';

@Injectable()
export class ShopFloorControlService {
  constructor(
    @InjectRepository(ShopFloorControl)
    private readonly shopFloorRepository: Repository<ShopFloorControl>,
  ) {}

  async create(createDto: CreateShopFloorControlDto): Promise<ShopFloorControlResponseDto> {
    const entryNumber =
      createDto.entryNumber ||
      (await nextDocumentNumber(this.shopFloorRepository, 'entryNumber', {
        format: (n) => `SFC-${new Date().getFullYear()}-${String(n).padStart(5, '0')}`,
      }));
    const entry = this.shopFloorRepository.create({
      ...createDto,
      entryNumber,
      status: ShopFloorStatus.PENDING,
    });

    const savedEntry = await this.shopFloorRepository.save(entry);
    return this.mapToResponseDto(savedEntry);
  }

  async findAll(filters?: {
    workOrderId?: string;
    workCenterId?: string;
    operatorId?: string;
    status?: ShopFloorStatus;
  }): Promise<ShopFloorControlResponseDto[]> {
    const query = this.shopFloorRepository.createQueryBuilder('sfc');

    if (filters?.workOrderId) {
      query.andWhere('sfc.workOrderId = :workOrderId', { workOrderId: filters.workOrderId });
    }

    if (filters?.workCenterId) {
      query.andWhere('sfc.workCenterId = :workCenterId', { workCenterId: filters.workCenterId });
    }

    if (filters?.operatorId) {
      query.andWhere('sfc.operatorId = :operatorId', { operatorId: filters.operatorId });
    }

    if (filters?.status) {
      query.andWhere('sfc.status = :status', { status: filters.status });
    }

    query.orderBy('sfc.startTime', 'DESC');

    const entries = await query.getMany();
    return entries.map((entry) => this.mapToResponseDto(entry));
  }

  async findOne(id: string): Promise<ShopFloorControlResponseDto> {
    const entry = await this.shopFloorRepository.findOne({ where: { id } });

    if (!entry) {
      throw new NotFoundException(`Shop Floor Control entry with ID ${id} not found`);
    }

    return this.mapToResponseDto(entry);
  }

  async update(
    id: string,
    updateDto: UpdateShopFloorControlDto,
  ): Promise<ShopFloorControlResponseDto> {
    const entry = await this.shopFloorRepository.findOne({ where: { id } });

    if (!entry) {
      throw new NotFoundException(`Shop Floor Control entry with ID ${id} not found`);
    }

    Object.assign(entry, updateDto);
    const updatedEntry = await this.shopFloorRepository.save(entry);
    return this.mapToResponseDto(updatedEntry);
  }

  async remove(id: string): Promise<void> {
    const entry = await this.shopFloorRepository.findOne({ where: { id } });

    if (!entry) {
      throw new NotFoundException(`Shop Floor Control entry with ID ${id} not found`);
    }

    await this.shopFloorRepository.remove(entry);
  }

  // Special operations
  /** Starts a pending entry, or resumes a paused one (keeping its original start time). */
  async startOperation(id: string): Promise<ShopFloorControlResponseDto> {
    const entry = await this.shopFloorRepository.findOne({ where: { id } });

    if (!entry) {
      throw new NotFoundException(`Shop Floor Control entry with ID ${id} not found`);
    }
    if (entry.status === ShopFloorStatus.IN_PROGRESS) {
      throw new BadRequestException(`${entry.entryNumber} is already running`);
    }
    if (entry.status === ShopFloorStatus.COMPLETED || entry.status === ShopFloorStatus.CANCELLED) {
      throw new BadRequestException(
        `${entry.entryNumber} is ${entry.status.toLowerCase()} and cannot be started`,
      );
    }

    const resuming = entry.status === ShopFloorStatus.PAUSED;
    entry.status = ShopFloorStatus.IN_PROGRESS;
    if (!resuming || !entry.startTime) {
      entry.startTime = new Date();
    }

    const updatedEntry = await this.shopFloorRepository.save(entry);
    return this.mapToResponseDto(updatedEntry);
  }

  /** Pauses a running entry; progress so far is kept. */
  async pauseOperation(id: string, reason?: string): Promise<ShopFloorControlResponseDto> {
    const entry = await this.shopFloorRepository.findOne({ where: { id } });

    if (!entry) {
      throw new NotFoundException(`Shop Floor Control entry with ID ${id} not found`);
    }
    if (entry.status !== ShopFloorStatus.IN_PROGRESS) {
      throw new BadRequestException(
        `Only a running entry can be paused; ${entry.entryNumber} is ${entry.status}`,
      );
    }

    entry.status = ShopFloorStatus.PAUSED;
    if (reason?.trim()) {
      const note = `Paused ${new Date().toISOString()}: ${reason.trim()}`;
      entry.remarks = entry.remarks ? `${entry.remarks}\n${note}` : note;
    }

    const updatedEntry = await this.shopFloorRepository.save(entry);
    return this.mapToResponseDto(updatedEntry);
  }

  async completeOperation(
    id: string,
    completedQty: number,
    counts: { rejectedQuantity?: number; reworkQuantity?: number } = {},
  ): Promise<ShopFloorControlResponseDto> {
    const entry = await this.shopFloorRepository.findOne({ where: { id } });

    if (!entry) {
      throw new NotFoundException(`Shop Floor Control entry with ID ${id} not found`);
    }
    if (entry.status === ShopFloorStatus.COMPLETED || entry.status === ShopFloorStatus.CANCELLED) {
      throw new BadRequestException(
        `${entry.entryNumber} is already ${entry.status.toLowerCase()}`,
      );
    }
    const qty =
      completedQty === undefined || completedQty === null
        ? Number(entry.completedQuantity)
        : Number(completedQty);
    if (!Number.isFinite(qty) || qty < 0) {
      throw new BadRequestException('completedQuantity must be a non-negative number');
    }

    entry.status = ShopFloorStatus.COMPLETED;
    entry.endTime = new Date();
    entry.completedQuantity = qty;
    for (const field of ['rejectedQuantity', 'reworkQuantity'] as const) {
      if (counts[field] === undefined || counts[field] === null) continue;
      const count = Number(counts[field]);
      if (!Number.isFinite(count) || count < 0) {
        throw new BadRequestException(`${field} must be a non-negative number`);
      }
      entry[field] = count;
    }
    if (counts.rejectedQuantity !== undefined && counts.rejectedQuantity !== null) {
      entry.acceptedQuantity = Math.max(0, qty - Number(entry.rejectedQuantity));
    }

    // Calculate duration
    if (entry.startTime && entry.endTime) {
      const durationMs = entry.endTime.getTime() - new Date(entry.startTime).getTime();
      entry.durationMinutes = Math.round(durationMs / 60000);
    }

    // Calculate efficiency
    if (Number(entry.standardTimeMinutes) > 0 && entry.durationMinutes > 0) {
      entry.efficiencyPercentage = Math.min(
        999.99,
        Math.round((Number(entry.standardTimeMinutes) / entry.durationMinutes) * 10000) / 100,
      );
    }

    const updatedEntry = await this.shopFloorRepository.save(entry);
    return this.mapToResponseDto(updatedEntry);
  }

  async reportDowntime(
    id: string,
    downtimeData: {
      category: string;
      minutes: number;
      reason: string;
      remarks?: string;
    },
  ): Promise<ShopFloorControlResponseDto> {
    const entry = await this.shopFloorRepository.findOne({ where: { id } });

    if (!entry) {
      throw new NotFoundException(`Shop Floor Control entry with ID ${id} not found`);
    }

    entry.hasDowntime = true;
    entry.downtimeCategory = downtimeData.category as any;
    entry.downtimeMinutes = downtimeData.minutes;
    entry.downtimeReason = downtimeData.reason;
    entry.downtimeRemarks = downtimeData.remarks ?? '';

    const updatedEntry = await this.shopFloorRepository.save(entry);
    return this.mapToResponseDto(updatedEntry);
  }

  private mapToResponseDto(entry: ShopFloorControl): ShopFloorControlResponseDto {
    return {
      id: entry.id,
      entryNumber: entry.entryNumber,
      activityType: entry.activityType,
      status: entry.status,
      workOrderId: entry.workOrderId,
      workOrderNumber: entry.workOrderNumber,
      itemId: entry.itemId,
      itemCode: entry.itemCode,
      itemName: entry.itemName,
      operationId: entry.operationId,
      operationCode: entry.operationCode,
      workCenterId: entry.workCenterId,
      workCenterCode: entry.workCenterCode,
      workCenterName: entry.workCenterName,
      operationName: entry.operationName,
      operatorId: entry.operatorId,
      operatorName: entry.operatorName,
      startTime: entry.startTime,
      endTime: entry.endTime,
      durationMinutes: entry.durationMinutes,
      standardTimeMinutes: entry.standardTimeMinutes,
      targetQuantity: entry.targetQuantity,
      completedQuantity: entry.completedQuantity,
      acceptedQuantity: entry.acceptedQuantity,
      rejectedQuantity: entry.rejectedQuantity,
      efficiencyPercentage: entry.efficiencyPercentage,
      hasDowntime: entry.hasDowntime,
      downtimeMinutes: entry.downtimeMinutes,
      remarks: entry.remarks,
      createdBy: entry.createdBy,
      updatedBy: entry.updatedBy,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
    };
  }
}
