import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SpecialPrice } from '../entities/special-price.entity';

@Injectable()
export class SpecialPriceService {
  constructor(
    @InjectRepository(SpecialPrice)
    private readonly repo: Repository<SpecialPrice>,
  ) {}

  async findAll(companyId?: string): Promise<SpecialPrice[]> {
    const where = companyId ? { companyId } : {};
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<SpecialPrice> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Special price ${id} not found`);
    return row;
  }

  /**
   * A new contract price waits for approval; pricing only applies active ones.
   * The approver is never taken from the request body.
   */
  async create(data: Partial<SpecialPrice>): Promise<SpecialPrice> {
    const { approvedBy: _a, status: _s, ...rest } = data;
    const entity = this.repo.create({ ...rest, status: 'pending_approval' });
    this.derive(entity);
    return this.repo.save(entity);
  }

  /** Editing the price or terms of an approved contract price sends it back for approval. */
  async update(id: string, data: Partial<SpecialPrice>): Promise<SpecialPrice> {
    const row = await this.findOne(id);
    const { approvedBy: _a, status, ...rest } = data;
    const repriced = (
      [
        'specialPrice',
        'standardPrice',
        'minOrderQty',
        'validFrom',
        'validTo',
        'productCode',
        'customerName',
      ] as const
    ).some((k) => rest[k] !== undefined && String(rest[k]) !== String(row[k] ?? ''));
    Object.assign(row, rest);
    if (status === 'revoked') row.status = 'revoked';
    else if (repriced) {
      row.status = 'pending_approval';
      row.approvedBy = null as unknown as string;
    }
    this.derive(row);
    return this.repo.save(row);
  }

  async approve(id: string): Promise<SpecialPrice> {
    const row = await this.findOne(id);
    if (row.status !== 'pending_approval') {
      throw new BadRequestException(
        `This special price is ${row.status.replace(/_/g, ' ')}, not awaiting approval`,
      );
    }
    row.status = 'active';
    row.approvedBy = TenantContext.current()?.username ?? 'system';
    return this.repo.save(row);
  }

  private derive(row: SpecialPrice) {
    const std = Number(row.standardPrice) || 0;
    const sp = Number(row.specialPrice) || 0;
    if (!(sp > 0)) throw new BadRequestException('Give the special price');
    if (std > 0 && sp > std)
      throw new BadRequestException('The special price is above the standard price');
    if (row.validFrom && row.validTo && new Date(row.validTo) < new Date(row.validFrom)) {
      throw new BadRequestException('The validity must end on or after it starts');
    }
    row.discountPercent = std > 0 ? Math.round(((std - sp) / std) * 10000) / 100 : 0;
  }

  async remove(id: string): Promise<{ deleted: boolean }> {
    const row = await this.findOne(id);
    await this.repo.remove(row);
    return { deleted: true };
  }
}
