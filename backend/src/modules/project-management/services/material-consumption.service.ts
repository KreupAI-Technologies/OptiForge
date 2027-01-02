import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MaterialConsumptionEntity } from '../entities/material-consumption.entity';
import { companyOr } from '../../../common/tenancy/tenant-context';

/**
 * Variance, cost and budget status follow the quantities: a consumption over
 * plan is "Over Budget", and "Critical" once it is more than 10% over.
 */
export function consumptionFigures(row: Partial<MaterialConsumptionEntity>) {
  const planned = Number(row.plannedQty) || 0;
  const consumed = Number(row.consumedQty) || 0;
  const round = (n: number) => Math.round(n * 100) / 100;
  const variance = round(planned - consumed);
  const variancePercent = planned ? round((variance / planned) * 100) : 0;
  const status =
    variance >= 0
      ? 'Within Budget'
      : planned && variancePercent >= -10
        ? 'Over Budget'
        : 'Critical';
  return {
    variance,
    variancePercent,
    totalCost: round(consumed * (Number(row.unitCost) || 0)),
    status,
  };
}

const hasQuantities = (data: Partial<MaterialConsumptionEntity>) =>
  data.plannedQty !== undefined || data.consumedQty !== undefined || data.unitCost !== undefined;

@Injectable()
export class MaterialConsumptionService {
  constructor(
    @InjectRepository(MaterialConsumptionEntity)
    private readonly repo: Repository<MaterialConsumptionEntity>,
  ) {}

  async findAll(
    companyId = companyOr(undefined, 'default'),
    status?: string,
  ): Promise<MaterialConsumptionEntity[]> {
    const where: any = { companyId };
    if (status) where.status = status;
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<MaterialConsumptionEntity> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Material consumption ${id} not found`);
    return row;
  }

  async create(data: Partial<MaterialConsumptionEntity>): Promise<MaterialConsumptionEntity> {
    const row = this.repo.create({ companyId: companyOr(undefined, 'default'), ...data });
    if (hasQuantities(data)) Object.assign(row, consumptionFigures(row));
    return this.repo.save(row);
  }

  async bulkCreate(
    items: Partial<MaterialConsumptionEntity>[],
  ): Promise<MaterialConsumptionEntity[]> {
    const rows = (items || []).map((item) =>
      this.repo.create({
        companyId: companyOr(undefined, 'default'),
        ...item,
        ...(hasQuantities(item) ? consumptionFigures(item) : {}),
      }),
    );
    if (rows.length === 0) return [];
    return this.repo.save(rows);
  }

  async update(
    id: string,
    data: Partial<MaterialConsumptionEntity>,
  ): Promise<MaterialConsumptionEntity> {
    const row = await this.findOne(id);
    const { id: _id, createdAt, updatedAt, ...rest } = data as any;
    Object.assign(row, rest);
    if (hasQuantities(rest)) Object.assign(row, consumptionFigures(row));
    return this.repo.save(row);
  }

  async remove(id: string): Promise<void> {
    const result = await this.repo.delete(id);
    if (result.affected === 0) throw new NotFoundException(`Material consumption ${id} not found`);
  }
}
