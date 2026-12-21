import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PriceListItem } from '../entities/price-list-item.entity';

@Injectable()
export class PriceListItemService {
  constructor(
    @InjectRepository(PriceListItem)
    private readonly repo: Repository<PriceListItem>,
  ) {}

  async findAll(companyId?: string): Promise<PriceListItem[]> {
    const where = companyId ? { companyId } : {};
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<PriceListItem> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Price list item ${id} not found`);
    return row;
  }

  async create(data: Partial<PriceListItem>): Promise<PriceListItem> {
    const price = Number(data.currentPrice ?? data.basePrice) || 0;
    if (price <= 0) throw new BadRequestException('Give the price');
    const entity = this.repo.create({
      ...data,
      basePrice: Number(data.basePrice) || price,
      currentPrice: price,
      priceChange: 0,
      priceChangePercent: 0,
    });
    return this.repo.save(entity);
  }

  /** Edits a price; a new current price records the change from the old one. */
  async update(id: string, data: Partial<PriceListItem>): Promise<PriceListItem> {
    const row = await this.findOne(id);
    const { priceChange: _c, priceChangePercent: _p, ...rest } = data;
    const old = Number(row.currentPrice) || 0;
    Object.assign(row, rest);
    if (data.currentPrice !== undefined && Number(data.currentPrice) !== old) {
      if (!(Number(data.currentPrice) > 0))
        throw new BadRequestException('The price must be above zero');
      this.recordChange(row, old, Number(data.currentPrice));
    }
    return this.repo.save(row);
  }

  /**
   * Moves the current price of every active item (of one category, or all) by
   * a percentage, effective from a date, rounding to whole rupees.
   */
  async bulkUpdate(input: {
    percent: number;
    category?: string;
    effectiveFrom?: string;
  }): Promise<{ updated: number }> {
    const percent = Number(input.percent);
    if (!Number.isFinite(percent) || percent === 0 || percent <= -100 || percent > 500) {
      throw new BadRequestException('Give a non-zero change between -99% and 500%');
    }
    const rows = await this.repo.find({
      where: { status: 'active', ...(input.category ? { category: input.category } : {}) },
    });
    if (!rows.length) throw new BadRequestException('No active prices match');
    const effectiveFrom = input.effectiveFrom ? new Date(input.effectiveFrom) : new Date();
    for (const row of rows) {
      const old = Number(row.currentPrice) || Number(row.basePrice) || 0;
      this.recordChange(row, old, Math.max(1, Math.round(old * (1 + percent / 100))));
      row.effectiveFrom = effectiveFrom;
    }
    await this.repo.save(rows);
    return { updated: rows.length };
  }

  private recordChange(row: PriceListItem, old: number, next: number) {
    row.currentPrice = next;
    row.priceChange = Math.round((next - old) * 100) / 100;
    row.priceChangePercent = old > 0 ? Math.round(((next - old) / old) * 10000) / 100 : 0;
  }

  async remove(id: string): Promise<{ deleted: boolean }> {
    const row = await this.findOne(id);
    await this.repo.remove(row);
    return { deleted: true };
  }
}
