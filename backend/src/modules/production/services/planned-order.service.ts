import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { nextDocumentNumber } from '../../../common/numbering';
import { requireFields } from '../../../common/validation/require-fields';
import {
  PlannedOrder,
  PlannedOrderStatus,
  PlannedOrderType,
} from '../entities/planned-order.entity';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { PurchaseRequisitionService } from '../../procurement/services/purchase-requisition.service';
import { PRPriority, PRType } from '../../procurement/entities/purchase-requisition.entity';
import { WorkOrderService } from './work-order.service';

export interface ReleasedDocument {
  type: 'purchase_requisition' | 'work_order';
  id: string;
  number: string;
}

const day = (d: Date | string | null | undefined): string | undefined =>
  d ? new Date(d).toISOString().slice(0, 10) : undefined;

const actor = () =>
  TenantContext.current()?.username ?? TenantContext.current()?.userId ?? 'system';

@Injectable()
export class PlannedOrderService {
  constructor(
    @InjectRepository(PlannedOrder)
    private readonly plannedOrderRepository: Repository<PlannedOrder>,
    private readonly purchaseRequisitions: PurchaseRequisitionService,
    private readonly workOrders: WorkOrderService,
  ) {}

  async create(createDto: Partial<PlannedOrder>): Promise<PlannedOrder> {
    requireFields(createDto, 'itemId', 'quantity', 'plannedStartDate', 'plannedEndDate');
    if (createDto.orderNumber) {
      const existing = await this.plannedOrderRepository.findOne({
        where: { orderNumber: createDto.orderNumber },
      });
      if (existing) {
        throw new BadRequestException(`Planned Order ${createDto.orderNumber} already exists`);
      }
    }

    const order = this.plannedOrderRepository.create({
      ...createDto,
      // Same series as the orders an MRP run plans.
      orderNumber:
        createDto.orderNumber ||
        (await nextDocumentNumber(this.plannedOrderRepository, 'orderNumber', {
          format: (n) => `PLO-${new Date().getFullYear()}-${String(n).padStart(5, '0')}`,
        })),
      dueDate: createDto.dueDate ?? createDto.plannedEndDate,
      createdBy: actor(),
    });
    return this.plannedOrderRepository.save(order);
  }

  async findAll(filters?: {
    companyId?: string;
    status?: PlannedOrderStatus;
    orderType?: PlannedOrderType;
    itemId?: string;
  }): Promise<PlannedOrder[]> {
    const query = this.plannedOrderRepository.createQueryBuilder('order');

    if (filters?.companyId) {
      query.andWhere('order.companyId = :companyId', { companyId: filters.companyId });
    }

    if (filters?.status) {
      query.andWhere('order.status = :status', { status: filters.status });
    }

    if (filters?.orderType) {
      query.andWhere('order.orderType = :orderType', { orderType: filters.orderType });
    }

    if (filters?.itemId) {
      query.andWhere('order.itemId = :itemId', { itemId: filters.itemId });
    }

    query.orderBy('order.plannedStartDate', 'ASC');
    return query.getMany();
  }

  async findOne(id: string): Promise<PlannedOrder> {
    const order = await this.plannedOrderRepository.findOne({ where: { id } });
    if (!order) {
      throw new NotFoundException(`Planned Order with ID ${id} not found`);
    }
    return order;
  }

  async update(id: string, updateDto: Partial<PlannedOrder>): Promise<PlannedOrder> {
    const order = await this.findOne(id);
    if (order.status === 'released') {
      throw new BadRequestException('Cannot modify released order');
    }
    Object.assign(order, updateDto);
    return this.plannedOrderRepository.save(order);
  }

  async remove(id: string): Promise<void> {
    const order = await this.findOne(id);
    if (order.status !== 'planned') {
      throw new BadRequestException('Only planned orders can be deleted');
    }
    await this.plannedOrderRepository.remove(order);
  }

  /**
   * Releases a planned (or firmed) order into the real document: a purchase
   * requisition for a buy order, a draft work order for a make order. The
   * order is claimed first, so two releases can't both create a document;
   * if creating it fails the claim is undone.
   */
  async release(id: string): Promise<{ plannedOrder: PlannedOrder; document: ReleasedDocument }> {
    const order = await this.findOne(id);
    if (order.orderType === 'transfer') {
      throw new BadRequestException('Transfer orders are released as stock transfers in Inventory');
    }
    const claim = await this.plannedOrderRepository.update(
      { id, status: In(['planned', 'firmed']) },
      { status: 'released' },
    );
    if (!claim.affected) {
      throw new BadRequestException(
        `Planned order ${order.orderNumber} is ${order.status}; only planned or firmed orders can be released`,
      );
    }
    try {
      const document =
        order.orderType === 'purchase'
          ? await this.raiseRequisition(order)
          : await this.raiseWorkOrder(order);
      await this.plannedOrderRepository.update({ id }, { releasedOrderId: document.id });
      return { plannedOrder: await this.findOne(id), document };
    } catch (err) {
      await this.plannedOrderRepository.update(
        { id, status: 'released' },
        { status: order.status },
      );
      throw err;
    }
  }

  private priorityOf(order: PlannedOrder): PRPriority {
    const daysLeft = order.dueDate
      ? (new Date(order.dueDate).getTime() - Date.now()) / 86_400_000
      : Infinity;
    if (order.priority <= 1 || daysLeft < (order.leadTimeDays ?? 0)) return PRPriority.URGENT;
    if (order.priority <= 3) return PRPriority.HIGH;
    return PRPriority.MEDIUM;
  }

  private async raiseRequisition(order: PlannedOrder): Promise<ReleasedDocument> {
    const qty = Number(order.quantity);
    const unit = order.estimatedCost != null && qty > 0 ? Number(order.estimatedCost) / qty : 0;
    const due = day(order.dueDate) ?? day(new Date())!;
    const pr = await this.purchaseRequisitions.create({
      prDate: day(new Date()),
      requiredByDate: due,
      priority: this.priorityOf(order),
      prType: PRType.STANDARD,
      requesterName: actor(),
      department: 'Production Planning',
      purpose: `MRP planned order ${order.orderNumber}`,
      justification: order.notes ?? undefined,
      items: [
        {
          lineNumber: 1,
          itemId: order.itemId,
          itemCode: order.itemCode,
          itemName: order.itemName,
          description: `Planned order ${order.orderNumber}`,
          uom: order.uom || 'PCS',
          quantity: qty,
          estimatedUnitPrice: unit,
          estimatedTotal: unit * qty,
          requiredDate: due,
        },
      ],
    } as any);
    return { type: 'purchase_requisition', id: pr.id, number: pr.prNumber };
  }

  private async raiseWorkOrder(order: PlannedOrder): Promise<ReleasedDocument> {
    const start = day(order.plannedStartDate) ?? day(new Date())!;
    const end = day(order.plannedEndDate) ?? day(order.dueDate) ?? start;
    const wo = await this.workOrders.create({
      workOrderName: `${order.itemName} (${order.orderNumber})`,
      description: order.notes ?? `From MRP planned order ${order.orderNumber}`,
      itemId: order.itemId,
      itemCode: order.itemCode,
      itemName: order.itemName,
      uom: order.uom || undefined,
      plannedQuantity: Number(order.quantity),
      bomId: order.bomId ?? undefined,
      routingId: order.routingId ?? undefined,
      plannedStartDate: start,
      plannedEndDate: end,
      requiredByDate: day(order.dueDate),
      workCenterId: order.workCenterId ?? undefined,
      targetWarehouseId: order.warehouseId ?? undefined,
    } as any);
    return { type: 'work_order', id: wo.id, number: (wo as any).workOrderNumber };
  }

  async firm(id: string): Promise<PlannedOrder> {
    const order = await this.findOne(id);
    if (order.status !== 'planned') {
      throw new BadRequestException(
        `Planned order ${order.orderNumber} is ${order.status}; only a planned order can be firmed`,
      );
    }
    order.status = 'firmed';
    order.firmedBy = actor();
    order.firmedAt = new Date();
    return this.plannedOrderRepository.save(order);
  }
}
