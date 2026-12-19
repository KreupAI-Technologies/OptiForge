import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { SupplierPortalCatalogItem } from '../entities/supplier-portal-catalog-item.entity';
import { PRPriority, PRType } from '../entities/purchase-requisition.entity';
import { MarketplaceCheckoutDto } from '../dto/marketplace.dto';
import { CreatePurchaseRequisitionDto, PurchaseRequisitionResponseDto } from '../dto';
import { PurchaseRequisitionService } from './purchase-requisition.service';
import { MARKETPLACE_PR_NOTE } from './marketplace-insights';

const DAY = 24 * 60 * 60 * 1000;
const isoDate = (d: Date) => d.toISOString().slice(0, 10);

/**
 * E-marketplace: buyers browse the active supplier catalogue items (kept by
 * the supplier portal) and check a cart out into a draft purchase
 * requisition, which then follows the normal requisition approval.
 * Prices come from the catalogue, never from the client.
 */
@Injectable()
export class MarketplaceService {
  constructor(
    @InjectRepository(SupplierPortalCatalogItem)
    private readonly catalog: Repository<SupplierPortalCatalogItem>,
    private readonly requisitions: PurchaseRequisitionService,
  ) {}

  async listCatalog(
    companyId: string,
    filters: { search?: string; category?: string; supplierId?: string } = {},
  ): Promise<SupplierPortalCatalogItem[]> {
    const q = this.catalog
      .createQueryBuilder('c')
      .where('c.companyId = :companyId', { companyId })
      .andWhere("c.status = 'active'")
      .orderBy('c.name', 'ASC')
      .take(500);
    if (filters.category) q.andWhere('c.category = :category', { category: filters.category });
    if (filters.supplierId) q.andWhere('c.supplierId = :supplierId', { supplierId: filters.supplierId });
    if (filters.search) {
      q.andWhere('(c.name ILIKE :s OR c.sku ILIKE :s OR c.description ILIKE :s)', {
        s: `%${filters.search.replace(/[%_\\]/g, '\\$&')}%`,
      });
    }
    return q.getMany();
  }

  async checkout(
    companyId: string,
    dto: MarketplaceCheckoutDto,
    now: Date = new Date(),
  ): Promise<PurchaseRequisitionResponseDto> {
    const ids = [...new Set(dto.items.map((i) => i.catalogItemId))];
    const found = await this.catalog.find({ where: { companyId, id: In(ids) } });
    const byId = new Map(found.map((c) => [c.id, c]));
    const missing = ids.filter((id) => !byId.get(id) || byId.get(id)!.status !== 'active');
    if (missing.length) {
      throw new BadRequestException(
        `Catalogue item(s) not available: ${missing.join(', ')}`,
      );
    }

    // The same item added twice becomes one line.
    const qty = new Map<string, number>();
    for (const line of dto.items) {
      qty.set(line.catalogItemId, (qty.get(line.catalogItemId) ?? 0) + line.quantity);
    }

    const lead = Math.max(0, ...found.map((c) => Number(c.leadTimeDays) || 0));
    const requiredByDate = dto.requiredByDate ?? isoDate(new Date(now.getTime() + Math.max(lead, 7) * DAY));
    const items = [...qty.entries()].map(([id, quantity], idx) => {
      const c = byId.get(id)!;
      const unit = Number(c.unitPrice) || 0;
      return {
        lineNumber: idx + 1,
        itemId: c.id,
        itemCode: c.sku,
        itemName: c.name,
        description: c.description || c.name,
        uom: c.uom || 'EA',
        quantity,
        estimatedUnitPrice: unit,
        estimatedTotal: Math.round(quantity * unit * 100) / 100,
        requiredDate: requiredByDate,
        notes: `Supplier: ${c.supplierName} (${c.supplierId})`,
      };
    });

    const ctx = TenantContext.current();
    const suppliers = [...new Set(found.map((c) => c.supplierName))].join(', ');
    const payload: CreatePurchaseRequisitionDto = {
      prDate: isoDate(now),
      requiredByDate,
      priority: dto.priority ?? PRPriority.MEDIUM,
      prType: PRType.STANDARD,
      requesterId: ctx?.userId ?? 'system',
      requesterName: ctx?.username ?? 'system',
      department: dto.department,
      items,
      purpose: dto.purpose?.trim() || `E-marketplace order from ${suppliers}`,
      notes: MARKETPLACE_PR_NOTE,
    };
    return this.requisitions.create(payload);
  }
}
