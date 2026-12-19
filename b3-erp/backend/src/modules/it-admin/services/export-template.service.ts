import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ExportTemplate } from '../entities/export-template.entity';

@Injectable()
export class ExportTemplateService {
  constructor(
    @InjectRepository(ExportTemplate)
    private readonly repository: Repository<ExportTemplate>,
  ) {}

  private defaults(): Partial<ExportTemplate>[] {
    return [
      { name: 'Sales Report', description: 'Export all sales-related data', format: 'excel', dataset: 'sales', tables: ['sales_orders', 'quotations', 'invoices', 'customers'], filters: ['date_range', 'status'] },
      { name: 'Production Data', description: 'Work orders, BOM, and quality data', format: 'csv', dataset: 'production', tables: ['work_orders', 'bom', 'quality_checks'], filters: ['date_range'] },
      { name: 'Inventory Snapshot', description: 'Current inventory and movements', format: 'json', dataset: 'inventory', tables: ['inventory', 'stock_movements', 'warehouses'], filters: [] },
      { name: 'Full Database Dump', description: 'Complete database export with schema', format: 'sql', dataset: 'all', tables: ['*'], filters: [] },
    ];
  }

  private async ensureSeeded(companyId?: string): Promise<void> {
    const count = await this.repository.count(
      companyId ? { where: { companyId } } : {},
    );
    if (count > 0) return;
    await this.repository.save(
      this.defaults().map((d) => this.repository.create({ ...d, companyId })),
    );
  }

  async findAll(filters?: {
    companyId?: string;
    dataset?: string;
  }): Promise<ExportTemplate[]> {
    await this.ensureSeeded(filters?.companyId);
    const where: Record<string, any> = {};
    if (filters?.companyId) where.companyId = filters.companyId;
    if (filters?.dataset && filters.dataset !== 'all')
      where.dataset = filters.dataset;
    return this.repository.find({ where, order: { name: 'ASC' } });
  }

  async findOne(id: string): Promise<ExportTemplate> {
    const item = await this.repository.findOne({ where: { id } });
    if (!item) throw new NotFoundException(`Export template ${id} not found`);
    return item;
  }

  async create(data: Partial<ExportTemplate>): Promise<ExportTemplate> {
    return this.repository.save(this.repository.create(data));
  }

  async update(
    id: string,
    data: Partial<ExportTemplate>,
  ): Promise<ExportTemplate> {
    const item = await this.findOne(id);
    Object.assign(item, data);
    return this.repository.save(item);
  }

  // Stamps lastUsedAt and returns the template so the UI can apply its selection.
  async apply(id: string): Promise<ExportTemplate> {
    const item = await this.findOne(id);
    item.lastUsedAt = new Date();
    return this.repository.save(item);
  }

  async remove(id: string): Promise<void> {
    const item = await this.findOne(id);
    await this.repository.remove(item);
  }

  // Static column schema for a target dataset (no DB access). Empty array when
  // the dataset is unknown — never fabricated for arbitrary tables.
}
