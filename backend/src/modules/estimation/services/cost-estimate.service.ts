import { foldExtraFields } from '../../../common/validation/extra-fields';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { actorOr } from '../../../common/tenancy/tenant-context';
import {
  CostEstimate,
  CostEstimateItem,
  CostEstimateStatus,
} from '../entities/cost-estimate.entity';
import { EstimateVersion } from '../entities/estimate-template.entity';
import {
  ReportDefinition,
  renderReport,
  ReportFormat,
} from '../../../common/utils/report-render.util';
import { nextDocumentNumber } from '../../../common/numbering';

const COST_TYPES = ['Material', 'Labor', 'Equipment', 'Overhead', 'Subcontractor'] as const;

/**
 * One estimate line as stored. The columns are required but the estimate
 * screens leave some blank: cost type defaults to Material, category to
 * General, unit to Unit, item number to the line number; the line total is
 * quantity x unit cost when not given.
 */
export function estimateLine(
  item: Partial<CostEstimateItem>,
  costEstimateId: string,
  index = 0,
): Partial<CostEstimateItem> {
  const quantity = Number(item.quantity) || 0;
  const unitCost = Number(item.unitCost) || 0;
  const costType = (COST_TYPES as readonly string[]).includes(String(item.costType))
    ? item.costType
    : 'Material';
  const { id: _id, ...rest } = item;
  void _id;
  return {
    ...rest,
    costEstimateId,
    itemNumber: String(item.itemNumber ?? '').trim() || String(index + 1),
    description: item.description ?? '',
    category: String(item.category ?? '').trim() || 'General',
    unit: String(item.unit ?? '').trim() || 'Unit',
    costType: costType as CostEstimateItem['costType'],
    quantity,
    unitCost,
    totalCost:
      item.totalCost != null && item.totalCost !== ('' as unknown)
        ? Number(item.totalCost)
        : quantity * unitCost,
  };
}

@Injectable()
export class CostEstimateService {
  constructor(
    @InjectRepository(CostEstimate)
    private costEstimateRepository: Repository<CostEstimate>,
    @InjectRepository(CostEstimateItem)
    private costEstimateItemRepository: Repository<CostEstimateItem>,
    @InjectRepository(EstimateVersion)
    private estimateVersionRepository: Repository<EstimateVersion>,
  ) {}

  async create(
    companyId: string,
    data: Partial<CostEstimate>,
    items?: Partial<CostEstimateItem>[],
  ): Promise<CostEstimate> {
    const estimateNumber = await this.generateEstimateNumber(companyId);

    const estimate = this.costEstimateRepository.create({
      ...foldExtraFields(CostEstimate, data),
      companyId,
      estimateNumber,
      createdBy: actorOr(data.createdBy),
    });

    const savedEstimate = await this.costEstimateRepository.save(estimate);

    if (items && items.length > 0) {
      const estimateItems = items.map((item, i) =>
        this.costEstimateItemRepository.create(estimateLine(item, savedEstimate.id, i)),
      );
      await this.costEstimateItemRepository.save(estimateItems);
      await this.recalculateTotals(savedEstimate.id);
    }

    return this.findOne(companyId, savedEstimate.id);
  }

  async findAll(
    companyId: string,
    filters?: {
      status?: CostEstimateStatus;
      customerId?: string;
      fromDate?: string;
      toDate?: string;
    },
  ): Promise<CostEstimate[]> {
    const query = this.costEstimateRepository
      .createQueryBuilder('estimate')
      .where('estimate.companyId = :companyId', { companyId })
      .orderBy('estimate.createdAt', 'DESC');

    if (filters?.status) {
      query.andWhere('estimate.status = :status', { status: filters.status });
    }
    if (filters?.customerId) {
      query.andWhere('estimate.customerId = :customerId', {
        customerId: filters.customerId,
      });
    }
    if (filters?.fromDate) {
      query.andWhere('estimate.createdAt >= :fromDate', {
        fromDate: filters.fromDate,
      });
    }
    if (filters?.toDate) {
      query.andWhere('estimate.createdAt <= :toDate', {
        toDate: filters.toDate,
      });
    }

    return query.getMany();
  }

  async findOne(companyId: string, id: string): Promise<CostEstimate> {
    const estimate = await this.costEstimateRepository.findOne({
      where: { id, companyId },
      relations: ['boq'],
    });
    if (!estimate) {
      throw new NotFoundException(`Cost Estimate with ID ${id} not found`);
    }
    return estimate;
  }

  async findItems(costEstimateId: string): Promise<CostEstimateItem[]> {
    return this.costEstimateItemRepository.find({
      where: { costEstimateId },
      order: { itemNumber: 'ASC' },
    });
  }

  /**
   * Build a tabular report definition for a single estimate (header metadata +
   * line items + cost summary) suitable for the shared report renderer.
   */
  async buildExportDefinition(companyId: string, id: string): Promise<ReportDefinition> {
    const estimate = await this.findOne(companyId, id);
    const items = await this.findItems(id);
    const currency = estimate.currency || '';

    const rows = items.map((it) => ({
      itemNumber: it.itemNumber || '',
      description: it.description || '',
      category: it.category || '',
      unit: it.unit || '',
      quantity: Number(it.quantity) || 0,
      unitCost: Number(it.unitCost) || 0,
      totalCost: Number(it.totalCost) || 0,
    }));

    return {
      title: `Estimate ${estimate.estimateNumber || estimate.id}`,
      subtitle: estimate.title || undefined,
      companyLabel: estimate.customerName || undefined,
      generatedAt: new Date(),
      columns: [
        { key: 'itemNumber', header: 'Item #', width: 12 },
        { key: 'description', header: 'Description', width: 40 },
        { key: 'category', header: 'Category', width: 18 },
        { key: 'unit', header: 'Unit', width: 10 },
        { key: 'quantity', header: 'Qty', width: 10, numeric: true },
        { key: 'unitCost', header: `Rate (${currency})`, width: 14, numeric: true },
        { key: 'totalCost', header: `Amount (${currency})`, width: 16, numeric: true },
      ],
      rows,
      summary: {
        Status: estimate.status,
        Version: estimate.version,
        'Material Cost': Number(estimate.materialCost) || 0,
        'Labor Cost': Number(estimate.laborCost) || 0,
        'Overhead Cost': Number(estimate.overheadCost) || 0,
        'Equipment Cost': Number(estimate.equipmentCost) || 0,
        'Subcontractor Cost': Number(estimate.subcontractorCost) || 0,
        Contingency: Number(estimate.contingency) || 0,
        [`Total (${currency})`]: Number(estimate.totalCost) || 0,
      },
    };
  }

  /** Render a single estimate to a downloadable buffer in the given format. */
  async exportEstimate(
    companyId: string,
    id: string,
    format: ReportFormat,
  ): Promise<{ buffer: Buffer; title: string }> {
    const def = await this.buildExportDefinition(companyId, id);
    const buffer = await renderReport(def, format);
    return { buffer, title: def.title };
  }

  async update(companyId: string, id: string, data: Partial<CostEstimate>): Promise<CostEstimate> {
    const estimate = await this.findOne(companyId, id);
    Object.assign(estimate, data);
    await this.costEstimateRepository.save(estimate);
    // The totals follow the lines and the percentages, whatever was sent.
    if (await this.costEstimateItemRepository.countBy({ costEstimateId: id })) {
      await this.recalculateTotals(id);
    }
    return this.findOne(companyId, id);
  }

  async updateItems(
    costEstimateId: string,
    items: Partial<CostEstimateItem>[],
  ): Promise<CostEstimateItem[]> {
    // Only an estimate of the signed-in company (tenant-scoped read) that is
    // still being worked on can have its lines replaced.
    const estimate = await this.costEstimateRepository.findOne({ where: { id: costEstimateId } });
    if (!estimate) throw new NotFoundException(`Cost Estimate with ID ${costEstimateId} not found`);
    if (
      estimate.status !== CostEstimateStatus.DRAFT &&
      estimate.status !== CostEstimateStatus.REJECTED
    ) {
      throw new BadRequestException(
        `Estimate ${estimate.estimateNumber} is ${estimate.status}: create a new version to change its lines`,
      );
    }
    if (!Array.isArray(items)) throw new BadRequestException('items must be an array');
    await this.costEstimateItemRepository.delete({ costEstimateId });

    const newItems = items.map((item, i) =>
      this.costEstimateItemRepository.create(estimateLine(item, costEstimateId, i)),
    );

    const savedItems = await this.costEstimateItemRepository.save(newItems);
    await this.recalculateTotals(costEstimateId);
    return savedItems;
  }

  async delete(companyId: string, id: string): Promise<void> {
    const estimate = await this.findOne(companyId, id);
    await this.costEstimateRepository.remove(estimate);
  }

  async submitForApproval(
    companyId: string,
    id: string,
    submittedBy: string,
  ): Promise<CostEstimate> {
    const estimate = await this.findOne(companyId, id);
    if (![CostEstimateStatus.DRAFT, CostEstimateStatus.REJECTED].includes(estimate.status)) {
      throw new BadRequestException(
        `Only draft or rejected estimates can be submitted (this one is ${estimate.status}).`,
      );
    }
    estimate.status = CostEstimateStatus.PENDING_APPROVAL;
    estimate.submittedBy = actorOr(submittedBy);
    estimate.submittedAt = new Date();
    return this.costEstimateRepository.save(estimate);
  }

  async approve(
    companyId: string,
    id: string,
    approvedBy: string,
    notes?: string,
  ): Promise<CostEstimate> {
    const estimate = await this.findOne(companyId, id);
    this.assertPending(estimate);
    assertNotOwnRecord(estimate as unknown as Record<string, unknown>);
    estimate.status = CostEstimateStatus.APPROVED;
    estimate.approvedBy = actorOr(approvedBy);
    estimate.approvedAt = new Date();
    if (notes !== undefined) estimate.approvalNotes = notes;
    return this.costEstimateRepository.save(estimate);
  }

  async reject(
    companyId: string,
    id: string,
    rejectedBy: string,
    notes?: string,
  ): Promise<CostEstimate> {
    const estimate = await this.findOne(companyId, id);
    this.assertPending(estimate);
    estimate.status = CostEstimateStatus.REJECTED;
    const by = actorOr(rejectedBy);
    estimate.approvalNotes = notes !== undefined ? notes : `Rejected by ${by}`;
    return this.costEstimateRepository.save(estimate);
  }

  private assertPending(estimate: CostEstimate): void {
    if (estimate.status !== CostEstimateStatus.PENDING_APPROVAL) {
      throw new BadRequestException(
        `Only estimates pending approval can be approved or rejected (this one is ${estimate.status}).`,
      );
    }
  }

  async createVersion(companyId: string, id: string, createdBy: string): Promise<CostEstimate> {
    const original = await this.findOne(companyId, id);
    const items = await this.findItems(id);

    const { id: _, estimateNumber, version, ...estimateData } = original;
    const newVersion = await this.create(
      companyId,
      {
        ...estimateData,
        version: version + 1,
        parentEstimateId: id,
        status: CostEstimateStatus.DRAFT,
        createdBy: actorOr(createdBy),
      },
      items.map(({ id: __, costEstimateId, ...itemData }) => itemData),
    );

    return newVersion;
  }

  async getCostBreakdown(
    companyId: string,
    id: string,
  ): Promise<{
    materialCost: number;
    laborCost: number;
    equipmentCost: number;
    overheadCost: number;
    subcontractorCost: number;
    directCost: number;
    indirectCost: number;
    contingency: number;
    totalCost: number;
    breakdown: { category: string; amount: number; percentage: number }[];
  }> {
    const estimate = await this.findOne(companyId, id);

    const breakdown = [
      { category: 'Material', amount: Number(estimate.materialCost) },
      { category: 'Labor', amount: Number(estimate.laborCost) },
      { category: 'Equipment', amount: Number(estimate.equipmentCost) },
      { category: 'Overhead', amount: Number(estimate.overheadCost) },
      { category: 'Subcontractor', amount: Number(estimate.subcontractorCost) },
      { category: 'Contingency', amount: Number(estimate.contingency) },
    ];

    const totalCost = Number(estimate.totalCost) || 1;

    return {
      materialCost: Number(estimate.materialCost),
      laborCost: Number(estimate.laborCost),
      equipmentCost: Number(estimate.equipmentCost),
      overheadCost: Number(estimate.overheadCost),
      subcontractorCost: Number(estimate.subcontractorCost),
      directCost: Number(estimate.directCost),
      indirectCost: Number(estimate.indirectCost),
      contingency: Number(estimate.contingency),
      totalCost: Number(estimate.totalCost),
      breakdown: breakdown.map((b) => ({
        ...b,
        percentage: (b.amount / totalCost) * 100,
      })),
    };
  }

  async findVersions(companyId: string, estimateId: string): Promise<EstimateVersion[]> {
    return this.estimateVersionRepository.find({
      where: { companyId, estimateId },
      order: { versionNumber: 'DESC', createdAt: 'DESC' },
    });
  }

  private async resolveComparable(
    companyId: string,
    id: string,
  ): Promise<{
    id: string;
    label: string;
    total: number;
    items: { key: string; description: string; total: number }[];
  }> {
    // Prefer a version snapshot; fall back to a CostEstimate row.
    const version = await this.estimateVersionRepository.findOne({
      where: { id, companyId },
    });
    if (version) {
      const snapshot = (version.snapshot || {}) as Record<string, unknown>;
      const total =
        version.newTotal != null
          ? Number(version.newTotal)
          : Number((snapshot as { totalCost?: number }).totalCost) || 0;
      const rawItems = Array.isArray((snapshot as { items?: unknown[] }).items)
        ? (snapshot as { items: Record<string, unknown>[] }).items
        : [];
      const items = rawItems.map((it, idx) => ({
        key: String(
          (it as { itemNumber?: string }).itemNumber ?? (it as { id?: string }).id ?? idx,
        ),
        description: String((it as { description?: string }).description ?? ''),
        total: Number((it as { totalCost?: number }).totalCost) || 0,
      }));
      return {
        id: version.id,
        label: `v${version.versionNumber}`,
        total,
        items,
      };
    }

    const estimate = await this.costEstimateRepository.findOne({
      where: { id, companyId },
    });
    if (!estimate) {
      throw new NotFoundException(`Estimate or version with ID ${id} not found`);
    }
    const estimateItems = await this.findItems(id);
    return {
      id: estimate.id,
      label: `${estimate.estimateNumber} v${estimate.version}`,
      total: Number(estimate.totalCost) || 0,
      items: estimateItems.map((it) => ({
        key: it.itemNumber,
        description: it.description,
        total: Number(it.totalCost) || 0,
      })),
    };
  }

  async compareDiff(
    companyId: string,
    baseId: string,
    targetId: string,
  ): Promise<{
    base: { id: string; label: string; total: number };
    target: { id: string; label: string; total: number };
    totals: {
      baseTotal: number;
      targetTotal: number;
      deltaValue: number;
      deltaPct: number;
    };
    changed: {
      key: string;
      description: string;
      changeType: 'added' | 'removed' | 'changed';
      baseTotal: number;
      targetTotal: number;
      deltaValue: number;
    }[];
  }> {
    const base = await this.resolveComparable(companyId, baseId);
    const target = await this.resolveComparable(companyId, targetId);

    const deltaValue = target.total - base.total;
    const deltaPct = base.total !== 0 ? (deltaValue / base.total) * 100 : 0;

    const baseMap = new Map(base.items.map((i) => [i.key, i]));
    const targetMap = new Map(target.items.map((i) => [i.key, i]));
    const keys = new Set([...baseMap.keys(), ...targetMap.keys()]);

    const changed: {
      key: string;
      description: string;
      changeType: 'added' | 'removed' | 'changed';
      baseTotal: number;
      targetTotal: number;
      deltaValue: number;
    }[] = [];

    for (const key of keys) {
      const b = baseMap.get(key);
      const t = targetMap.get(key);
      if (b && !t) {
        changed.push({
          key,
          description: b.description,
          changeType: 'removed',
          baseTotal: b.total,
          targetTotal: 0,
          deltaValue: -b.total,
        });
      } else if (!b && t) {
        changed.push({
          key,
          description: t.description,
          changeType: 'added',
          baseTotal: 0,
          targetTotal: t.total,
          deltaValue: t.total,
        });
      } else if (b && t && b.total !== t.total) {
        changed.push({
          key,
          description: t.description || b.description,
          changeType: 'changed',
          baseTotal: b.total,
          targetTotal: t.total,
          deltaValue: t.total - b.total,
        });
      }
    }

    return {
      base: { id: base.id, label: base.label, total: base.total },
      target: { id: target.id, label: target.label, total: target.total },
      totals: {
        baseTotal: base.total,
        targetTotal: target.total,
        deltaValue,
        deltaPct,
      },
      changed,
    };
  }

  private async recalculateTotals(costEstimateId: string): Promise<void> {
    const items = await this.costEstimateItemRepository.find({
      where: { costEstimateId },
    });

    let materialCost = 0;
    let laborCost = 0;
    let equipmentCost = 0;
    let overheadCost = 0;
    let subcontractorCost = 0;

    items.forEach((item) => {
      const cost = Number(item.totalCost);
      switch (item.costType) {
        case 'Material':
          materialCost += cost;
          break;
        case 'Labor':
          laborCost += cost;
          break;
        case 'Equipment':
          equipmentCost += cost;
          break;
        case 'Overhead':
          overheadCost += cost;
          break;
        case 'Subcontractor':
          subcontractorCost += cost;
          break;
      }
    });

    const directCost = materialCost + laborCost + equipmentCost + subcontractorCost;
    const estimate = await this.costEstimateRepository.findOne({
      where: { id: costEstimateId },
    });
    // Works and office overhead are percentages on top of all lines.
    const share = estimate as { [field: string]: unknown } | null;
    const overheadPercent =
      (Number(share?.manufacturingOverheadPercent) || 0) +
      (Number(share?.administrativeOverheadPercent) || 0);
    const indirectCost = overheadCost + ((directCost + overheadCost) * overheadPercent) / 100;

    if (estimate) {
      const contingency =
        (directCost + indirectCost) * (Number(estimate.contingencyPercentage) / 100);
      const totalCost = directCost + indirectCost + contingency;

      await this.costEstimateRepository.update(costEstimateId, {
        materialCost,
        laborCost,
        equipmentCost,
        overheadCost,
        subcontractorCost,
        directCost,
        indirectCost,
        contingency,
        totalCost,
      });
    }
  }

  private async generateEstimateNumber(companyId: string): Promise<string> {
    return nextDocumentNumber(this.costEstimateRepository, 'estimateNumber', {
      companyId,
      format: (next) => {
        const year = new Date().getFullYear();
        return `EST-${year}-${String(next).padStart(5, '0')}`;
      },
    });
  }
}
