import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  AdjustmentReason,
  AdjustmentReasonStatus,
} from '../entities/adjustment-reason.entity';
import {
  CreateAdjustmentReasonDto,
  UpdateAdjustmentReasonDto,
} from '../dto/adjustment-reason.dto';

@Injectable()
export class AdjustmentReasonService {
  constructor(
    @InjectRepository(AdjustmentReason)
    private readonly adjustmentReasonRepository: Repository<AdjustmentReason>,
  ) {}

  async findAll(filters?: {
    status?: string;
    reasonType?: string;
    search?: string;
  }): Promise<AdjustmentReason[]> {
    const qb = this.adjustmentReasonRepository
      .createQueryBuilder('reason')
      .orderBy('reason.sortOrder', 'ASC')
      .addOrderBy('reason.code', 'ASC');

    if (filters?.status) {
      qb.andWhere('reason.status = :status', { status: filters.status });
    }
    if (filters?.reasonType) {
      qb.andWhere('reason.reasonType = :reasonType', {
        reasonType: filters.reasonType,
      });
    }
    if (filters?.search) {
      qb.andWhere(
        '(LOWER(reason.code) LIKE :search OR LOWER(reason.name) LIKE :search)',
        { search: `%${filters.search.toLowerCase()}%` },
      );
    }

    return qb.getMany();
  }

  async findOne(id: string): Promise<AdjustmentReason | null> {
    return this.adjustmentReasonRepository.findOne({ where: { id } });
  }

  async getStatistics(): Promise<{
    total: number;
    active: number;
    inactive: number;
  }> {
    const [total, active] = await Promise.all([
      this.adjustmentReasonRepository.count(),
      this.adjustmentReasonRepository.count({
        where: { status: AdjustmentReasonStatus.ACTIVE },
      }),
    ]);
    return { total, active, inactive: total - active };
  }

  async create(dto: CreateAdjustmentReasonDto): Promise<AdjustmentReason> {
    const code = dto.code.trim().toUpperCase();
    if (await this.adjustmentReasonRepository.findOne({ where: { code } })) {
      throw new ConflictException(`Reason code ${code} already exists`);
    }
    return this.adjustmentReasonRepository.save(
      this.adjustmentReasonRepository.create({ ...dto, code }),
    );
  }

  async update(id: string, dto: UpdateAdjustmentReasonDto): Promise<AdjustmentReason> {
    const reason = await this.adjustmentReasonRepository.findOne({ where: { id } });
    if (!reason) throw new NotFoundException(`Adjustment reason ${id} not found`);
    if (dto.code) {
      const code = dto.code.trim().toUpperCase();
      const clash = await this.adjustmentReasonRepository.findOne({ where: { code } });
      if (clash && clash.id !== id) throw new ConflictException(`Reason code ${code} already exists`);
      dto = { ...dto, code };
    }
    Object.assign(reason, dto);
    return this.adjustmentReasonRepository.save(reason);
  }

  async remove(id: string): Promise<void> {
    const result = await this.adjustmentReasonRepository.delete({ id });
    if (!result.affected) throw new NotFoundException(`Adjustment reason ${id} not found`);
  }
}
