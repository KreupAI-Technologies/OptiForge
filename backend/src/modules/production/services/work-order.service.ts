import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Not, Repository } from 'typeorm';
import {
  WorkOrder,
  WorkOrderStatus,
  WorkOrderPriority,
  WorkOrderType,
} from '../entities/work-order.entity';
import { BOM, BOMStatus } from '../entities/bom.entity';
import { WorkOrderItem } from '../entities/work-order-item.entity';
import { CreateWorkOrderDto, UpdateWorkOrderDto, WorkOrderResponseDto } from '../dto';
import { EventBusService } from '../../workflow/services/event-bus.service';
import { nextDocumentNumber } from '../../../common/numbering';
import { TenantContext } from '../../../common/tenancy/tenant-context';

@Injectable()
export class WorkOrderService {
  constructor(
    @InjectRepository(WorkOrder)
    private readonly workOrderRepository: Repository<WorkOrder>,
    @InjectRepository(WorkOrderItem)
    private readonly workOrderItemRepository: Repository<WorkOrderItem>,
    private readonly eventBus: EventBusService,
  ) {}

  async create(createDto: CreateWorkOrderDto): Promise<WorkOrderResponseDto> {
    const savedWorkOrder = await this.insertWorkOrder(this.workOrderRepository, createDto);
    this.emitCreated(savedWorkOrder);
    return this.mapToResponseDto(savedWorkOrder);
  }

  /** Saves a draft work order through `repo` (a transaction's, or the injected one). */
  private async insertWorkOrder(
    repo: Repository<WorkOrder>,
    createDto: CreateWorkOrderDto,
  ): Promise<WorkOrder> {
    if (!createDto.workOrderNumber) {
      createDto.workOrderNumber = await this.nextWorkOrderNumber(repo);
    }
    const existing = await repo.findOne({
      where: { workOrderNumber: createDto.workOrderNumber },
    });

    if (existing) {
      throw new BadRequestException(`Work Order ${createDto.workOrderNumber} already exists`);
    }

    const workOrder = repo.create({
      ...createDto,
      status: WorkOrderStatus.DRAFT,
      pendingQuantity: createDto.plannedQuantity,
    });

    return repo.save(workOrder);
  }

  private emitCreated(savedWorkOrder: WorkOrder): void {
    this.eventBus.emitWorkOrderCreated({
      workOrderId: savedWorkOrder.id,
      workOrderNumber: savedWorkOrder.workOrderNumber,
      orderId: savedWorkOrder.salesOrderId,
      orderNumber: savedWorkOrder.salesOrderNumber,
      itemId: savedWorkOrder.itemId,
      itemName: savedWorkOrder.itemName,
      quantity: savedWorkOrder.plannedQuantity,
      unit: savedWorkOrder.uom,
      plannedStartDate: savedWorkOrder.plannedStartDate,
      plannedEndDate: savedWorkOrder.plannedEndDate,
      status: savedWorkOrder.status,
      priority: savedWorkOrder.priority as any,
      userId: savedWorkOrder.createdBy,
    });
  }

  async findAll(filters?: {
    status?: WorkOrderStatus;
    itemId?: string;
    workCenterId?: string;
    customerId?: string;
    productionPlanId?: string;
  }): Promise<WorkOrderResponseDto[]> {
    const query = this.workOrderRepository.createQueryBuilder('wo');

    if (filters?.status) {
      query.andWhere('wo.status = :status', { status: filters.status });
    }

    if (filters?.itemId) {
      query.andWhere('wo.itemId = :itemId', { itemId: filters.itemId });
    }

    if (filters?.workCenterId) {
      query.andWhere('wo.workCenterId = :workCenterId', {
        workCenterId: filters.workCenterId,
      });
    }

    if (filters?.productionPlanId) {
      query.andWhere('wo.productionPlanId = :productionPlanId', {
        productionPlanId: filters.productionPlanId,
      });
    }

    if (filters?.customerId) {
      query.andWhere('wo.customerId = :customerId', {
        customerId: filters.customerId,
      });
    }

    query.orderBy('wo.createdAt', 'DESC');

    const workOrders = await query.getMany();
    return workOrders.map((wo) => this.mapToResponseDto(wo));
  }

  /** A work order by its number (what a barcode/QR label on the traveller carries). */
  async findByNumber(workOrderNumber: string): Promise<WorkOrderResponseDto> {
    const workOrder = await this.workOrderRepository.findOne({
      where: { workOrderNumber: workOrderNumber.trim() },
      relations: ['items'],
    });
    if (!workOrder) {
      throw new NotFoundException(`Work Order ${workOrderNumber} not found`);
    }
    return this.mapToResponseDto(workOrder);
  }

  async findOne(id: string): Promise<WorkOrderResponseDto> {
    const workOrder = await this.workOrderRepository.findOne({
      where: { id },
      relations: ['items'],
    });

    if (!workOrder) {
      throw new NotFoundException(`Work Order with ID ${id} not found`);
    }

    return this.mapToResponseDto(workOrder);
  }

  async update(id: string, updateDto: UpdateWorkOrderDto): Promise<WorkOrderResponseDto> {
    const workOrder = await this.workOrderRepository.findOne({
      where: { id },
    });

    if (!workOrder) {
      throw new NotFoundException(`Work Order with ID ${id} not found`);
    }

    // Validate status transitions
    if (
      workOrder.status === WorkOrderStatus.COMPLETED ||
      workOrder.status === WorkOrderStatus.CLOSED
    ) {
      throw new BadRequestException('Cannot modify completed or closed work orders');
    }

    Object.assign(workOrder, updateDto);
    const { estimatedMaterialCost, estimatedLaborCost, estimatedOverheadCost } = updateDto;
    if ([estimatedMaterialCost, estimatedLaborCost, estimatedOverheadCost].some((c) => c != null)) {
      workOrder.estimatedTotalCost =
        Number(workOrder.estimatedMaterialCost || 0) +
        Number(workOrder.estimatedLaborCost || 0) +
        Number(workOrder.estimatedOverheadCost || 0);
    }
    const updatedWorkOrder = await this.workOrderRepository.save(workOrder);
    return this.mapToResponseDto(updatedWorkOrder);
  }

  async remove(id: string): Promise<void> {
    const workOrder = await this.workOrderRepository.findOne({
      where: { id },
    });

    if (!workOrder) {
      throw new NotFoundException(`Work Order with ID ${id} not found`);
    }

    if (workOrder.status !== WorkOrderStatus.DRAFT) {
      throw new BadRequestException('Only draft work orders can be deleted');
    }

    await this.workOrderRepository.remove(workOrder);
  }

  // Workflow operations
  async submit(id: string, submittedBy: string): Promise<WorkOrderResponseDto> {
    const workOrder = await this.workOrderRepository.findOne({
      where: { id },
    });

    if (!workOrder) {
      throw new NotFoundException(`Work Order with ID ${id} not found`);
    }

    if (workOrder.status !== WorkOrderStatus.DRAFT) {
      throw new BadRequestException('Only draft work orders can be submitted');
    }

    workOrder.status = WorkOrderStatus.SUBMITTED;
    workOrder.submittedBy = submittedBy;
    workOrder.submittedAt = new Date();

    const updatedWorkOrder = await this.workOrderRepository.save(workOrder);
    return this.mapToResponseDto(updatedWorkOrder);
  }

  async release(id: string, releasedBy: string): Promise<WorkOrderResponseDto> {
    const workOrder = await this.workOrderRepository.findOne({
      where: { id },
    });

    if (!workOrder) {
      throw new NotFoundException(`Work Order with ID ${id} not found`);
    }

    if (workOrder.status !== WorkOrderStatus.SUBMITTED) {
      throw new BadRequestException('Only submitted work orders can be released');
    }

    workOrder.status = WorkOrderStatus.RELEASED;
    workOrder.releasedBy = releasedBy;
    workOrder.releasedAt = new Date();

    const updatedWorkOrder = await this.workOrderRepository.save(workOrder);

    // Emit work order released event - triggers material issue
    this.eventBus.emitWorkOrderReleased({
      workOrderId: updatedWorkOrder.id,
      workOrderNumber: updatedWorkOrder.workOrderNumber,
      orderId: updatedWorkOrder.salesOrderId,
      orderNumber: updatedWorkOrder.salesOrderNumber,
      itemId: updatedWorkOrder.itemId,
      itemName: updatedWorkOrder.itemName,
      quantity: updatedWorkOrder.plannedQuantity,
      unit: updatedWorkOrder.uom,
      plannedStartDate: updatedWorkOrder.plannedStartDate,
      plannedEndDate: updatedWorkOrder.plannedEndDate,
      status: updatedWorkOrder.status,
      priority: updatedWorkOrder.priority as any,
      userId: releasedBy,
    });

    return this.mapToResponseDto(updatedWorkOrder);
  }

  async start(id: string, startedBy: string): Promise<WorkOrderResponseDto> {
    const workOrder = await this.workOrderRepository.findOne({
      where: { id },
    });

    if (!workOrder) {
      throw new NotFoundException(`Work Order with ID ${id} not found`);
    }

    if (workOrder.status !== WorkOrderStatus.RELEASED) {
      throw new BadRequestException('Only released work orders can be started');
    }

    workOrder.status = WorkOrderStatus.IN_PROGRESS;
    workOrder.startedBy = startedBy;
    workOrder.startedAt = new Date();
    workOrder.actualStartDate = new Date();

    const updatedWorkOrder = await this.workOrderRepository.save(workOrder);

    // Emit work order started event
    this.eventBus.emitWorkOrderStarted({
      workOrderId: updatedWorkOrder.id,
      workOrderNumber: updatedWorkOrder.workOrderNumber,
      orderId: updatedWorkOrder.salesOrderId,
      orderNumber: updatedWorkOrder.salesOrderNumber,
      itemId: updatedWorkOrder.itemId,
      itemName: updatedWorkOrder.itemName,
      quantity: updatedWorkOrder.plannedQuantity,
      unit: updatedWorkOrder.uom,
      plannedStartDate: updatedWorkOrder.plannedStartDate,
      plannedEndDate: updatedWorkOrder.plannedEndDate,
      status: updatedWorkOrder.status,
      priority: updatedWorkOrder.priority as any,
      userId: startedBy,
    });

    return this.mapToResponseDto(updatedWorkOrder);
  }

  async complete(id: string, completedBy: string): Promise<WorkOrderResponseDto> {
    const workOrder = await this.workOrderRepository.findOne({
      where: { id },
    });

    if (!workOrder) {
      throw new NotFoundException(`Work Order with ID ${id} not found`);
    }

    if (workOrder.status !== WorkOrderStatus.IN_PROGRESS) {
      throw new BadRequestException('Only in-progress work orders can be completed');
    }

    workOrder.status = WorkOrderStatus.COMPLETED;
    workOrder.completedBy = completedBy;
    workOrder.completedAt = new Date();
    workOrder.actualEndDate = new Date();
    workOrder.productionCompleted = true;
    workOrder.progressPercentage = 100;

    const updatedWorkOrder = await this.workOrderRepository.save(workOrder);

    // Emit work order completed event - triggers QC and finished goods receipt
    this.eventBus.emitWorkOrderCompleted({
      workOrderId: updatedWorkOrder.id,
      workOrderNumber: updatedWorkOrder.workOrderNumber,
      orderId: updatedWorkOrder.salesOrderId,
      orderNumber: updatedWorkOrder.salesOrderNumber,
      itemId: updatedWorkOrder.itemId,
      itemName: updatedWorkOrder.itemName,
      quantity: updatedWorkOrder.producedQuantity || updatedWorkOrder.plannedQuantity,
      unit: updatedWorkOrder.uom,
      plannedStartDate: updatedWorkOrder.plannedStartDate,
      plannedEndDate: updatedWorkOrder.plannedEndDate,
      status: updatedWorkOrder.status,
      priority: updatedWorkOrder.priority as any,
      userId: completedBy,
    });

    return this.mapToResponseDto(updatedWorkOrder);
  }

  /**
   * Put an in-progress work order on hold (GAP-23: "Pause job" on the finite
   * schedule). The reason is appended to the work order notes so the hold is
   * visible on the record.
   */
  async hold(id: string, reason?: string): Promise<WorkOrderResponseDto> {
    const workOrder = await this.workOrderRepository.findOne({ where: { id } });
    if (!workOrder) {
      throw new NotFoundException(`Work Order with ID ${id} not found`);
    }
    if (workOrder.status !== WorkOrderStatus.IN_PROGRESS) {
      throw new BadRequestException('Only in-progress work orders can be put on hold');
    }
    workOrder.status = WorkOrderStatus.ON_HOLD;
    const line = `[${new Date().toISOString()}] On hold${reason ? `: ${reason}` : ''}`;
    workOrder.notes = workOrder.notes ? `${workOrder.notes}\n${line}` : line;
    const saved = await this.workOrderRepository.save(workOrder);
    return this.mapToResponseDto(saved);
  }

  /** Resume a work order that is on hold. */
  async resume(id: string): Promise<WorkOrderResponseDto> {
    const workOrder = await this.workOrderRepository.findOne({ where: { id } });
    if (!workOrder) {
      throw new NotFoundException(`Work Order with ID ${id} not found`);
    }
    if (workOrder.status !== WorkOrderStatus.ON_HOLD) {
      throw new BadRequestException('Only work orders on hold can be resumed');
    }
    workOrder.status = WorkOrderStatus.IN_PROGRESS;
    const line = `[${new Date().toISOString()}] Resumed`;
    workOrder.notes = workOrder.notes ? `${workOrder.notes}\n${line}` : line;
    const saved = await this.workOrderRepository.save(workOrder);
    return this.mapToResponseDto(saved);
  }

  async close(id: string, closedBy: string): Promise<WorkOrderResponseDto> {
    const workOrder = await this.workOrderRepository.findOne({
      where: { id },
    });

    if (!workOrder) {
      throw new NotFoundException(`Work Order with ID ${id} not found`);
    }

    if (workOrder.status !== WorkOrderStatus.COMPLETED) {
      throw new BadRequestException('Only completed work orders can be closed');
    }

    workOrder.status = WorkOrderStatus.CLOSED;
    workOrder.closedBy = closedBy;
    workOrder.closedAt = new Date();

    const updatedWorkOrder = await this.workOrderRepository.save(workOrder);
    return this.mapToResponseDto(updatedWorkOrder);
  }

  async cancel(id: string, cancelledBy: string, reason: string): Promise<WorkOrderResponseDto> {
    const workOrder = await this.workOrderRepository.findOne({
      where: { id },
    });

    if (!workOrder) {
      throw new NotFoundException(`Work Order with ID ${id} not found`);
    }

    if (
      workOrder.status === WorkOrderStatus.COMPLETED ||
      workOrder.status === WorkOrderStatus.CLOSED
    ) {
      throw new BadRequestException('Cannot cancel completed or closed work orders');
    }

    workOrder.status = WorkOrderStatus.CANCELLED;
    workOrder.cancelledBy = cancelledBy;
    workOrder.cancelledAt = new Date();
    workOrder.cancellationReason = reason;

    const updatedWorkOrder = await this.workOrderRepository.save(workOrder);
    return this.mapToResponseDto(updatedWorkOrder);
  }

  async updateProgress(
    id: string,
    producedQty: number,
    rejectedQty?: number,
    remarks?: string,
  ): Promise<WorkOrderResponseDto> {
    const workOrder = await this.workOrderRepository.findOne({
      where: { id },
    });

    if (!workOrder) {
      throw new NotFoundException(`Work Order with ID ${id} not found`);
    }

    producedQty = Number(producedQty);
    if (!Number.isFinite(producedQty) || producedQty < 0) {
      throw new BadRequestException('producedQuantity must be a non-negative number');
    }
    workOrder.producedQuantity = producedQty;
    if (rejectedQty !== undefined && rejectedQty !== null) {
      const rejected = Number(rejectedQty);
      if (!Number.isFinite(rejected) || rejected < 0) {
        throw new BadRequestException('rejectedQuantity must be a non-negative number');
      }
      workOrder.rejectedQuantity = rejected;
    }
    workOrder.pendingQuantity = workOrder.plannedQuantity - producedQty;
    workOrder.progressPercentage = (producedQty / workOrder.plannedQuantity) * 100;

    if (remarks?.trim()) {
      const line = `${new Date().toISOString().slice(0, 10)}: ${remarks.trim()}`;
      workOrder.notes = workOrder.notes ? `${workOrder.notes}\n${line}` : line;
    }

    const updatedWorkOrder = await this.workOrderRepository.save(workOrder);
    return this.mapToResponseDto(updatedWorkOrder);
  }

  /**
   * Draft work orders for a sales order that production has accepted: one per
   * order line with a quantity, on the line's BOM (or the item's default active
   * BOM), due by the line's delivery date or the order's requested date.
   *
   * Idempotent and all-or-nothing: the batch is created in one transaction
   * under a lock on the sales order, so a failure part-way leaves no work
   * orders (the retry then creates them all), and concurrent calls for the
   * same order wait for each other; the later one finds the first one's work
   * orders and returns them instead of doubling production.
   */
  async createForSalesOrder(
    order: SalesOrderForProduction,
  ): Promise<{ created: boolean; workOrders: WorkOrderResponseDto[] }> {
    if (!order?.orderId) throw new BadRequestException('A sales order is required');
    const result = await this.workOrderRepository.manager.transaction(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `work_orders:sales_order:${TenantContext.companyId() ?? ''}:${order.orderId}`,
      ]);
      const existing = await m.getRepository(WorkOrder).find({
        where: { salesOrderId: order.orderId, status: Not(WorkOrderStatus.CANCELLED) },
        order: { workOrderNumber: 'ASC' },
      });
      if (existing.length) return { created: false, rows: existing };
      return { created: true, rows: await this.insertForSalesOrder(m, order) };
    });
    // Announce new work orders only once they are committed.
    if (result.created) result.rows.forEach((wo) => this.emitCreated(wo));
    return {
      created: result.created,
      workOrders: result.rows.map((wo) => this.mapToResponseDto(wo)),
    };
  }

  private async insertForSalesOrder(
    m: EntityManager,
    order: SalesOrderForProduction,
  ): Promise<WorkOrder[]> {
    const lines = (order.items ?? []).filter((i) => Number(i?.quantity) > 0);
    if (!lines.length) throw new BadRequestException('The sales order has no lines to produce');

    const boms = m.getRepository(BOM);
    const itemIds = [
      ...new Set(lines.filter((l) => !l.bomId && l.itemId).map((l) => l.itemId as string)),
    ];
    const defaults = itemIds.length
      ? await boms.find({
          where: { itemId: In(itemIds), isActive: true, status: BOMStatus.ACTIVE },
        })
      : [];
    const bomIds = lines.map((l) => l.bomId).filter(Boolean) as string[];
    const named = bomIds.length ? await boms.find({ where: { id: In(bomIds) } }) : [];
    const pickBom = (line: SalesOrderLineForProduction): BOM | undefined => {
      if (line.bomId) return named.find((b) => b.id === line.bomId);
      const forItem = defaults.filter((b) => b.itemId === line.itemId);
      return (
        forItem.find((b) => b.isDefault) ??
        forItem.sort((a, b) => (b.version ?? 0) - (a.version ?? 0))[0]
      );
    };

    const day = (d?: string | Date | null) =>
      d ? new Date(d).toISOString().slice(0, 10) : undefined;
    const start = day(new Date())!;
    const fallbackDue = day(new Date(Date.now() + 14 * 86400000))!;
    const created: WorkOrder[] = [];
    for (const line of lines) {
      const due = day(line.deliveryDate) ?? day(order.requestedDeliveryDate) ?? fallbackDue;
      const bom = pickBom(line);
      const wo = await this.insertWorkOrder(m.getRepository(WorkOrder), {
        workOrderName:
          `${order.orderNumber ?? 'Sales order'}: ${line.itemName ?? line.itemCode ?? 'item'}`.slice(
            0,
            255,
          ),
        description: line.specifications || line.description || undefined,
        workOrderType: WorkOrderType.PRODUCTION,
        priority: WorkOrderPriority.NORMAL,
        itemId: line.itemId || line.itemCode || '',
        itemCode: line.itemCode || line.itemId || 'N/A',
        itemName: line.itemName || line.itemCode || 'Item',
        uom: line.unit || 'PCS',
        plannedQuantity: Number(line.quantity),
        bomId: bom?.id,
        bomCode: bom?.bomCode,
        bomVersion: bom?.version,
        plannedStartDate: start,
        plannedEndDate: due < start ? start : due,
        requiredByDate: due,
        salesOrderId: order.orderId,
        salesOrderNumber: order.orderNumber,
        customerId: order.customerId,
        customerName: order.customerName,
        projectId: order.projectId,
        projectCode: order.projectCode,
        notes: order.projectCode ? `Project ${order.projectCode}` : undefined,
        createdBy: order.createdBy || 'system',
      } as any);
      created.push(wo);
    }
    return created;
  }

  /** Next number in the WO-YYYY-NNNNN series, for orders created without one. */
  async nextWorkOrderNumber(
    repo: Repository<WorkOrder> = this.workOrderRepository,
  ): Promise<string> {
    return nextDocumentNumber(repo, 'workOrderNumber', {
      format: (n) => `WO-${new Date().getFullYear()}-${String(n).padStart(5, '0')}`,
    });
  }

  private mapToResponseDto(workOrder: WorkOrder): WorkOrderResponseDto {
    return {
      id: workOrder.id,
      workOrderNumber: workOrder.workOrderNumber,
      workOrderName: workOrder.workOrderName,
      description: workOrder.description,
      workOrderType: workOrder.workOrderType,
      status: workOrder.status,
      priority: workOrder.priority,
      itemId: workOrder.itemId,
      itemCode: workOrder.itemCode,
      itemName: workOrder.itemName,
      uom: workOrder.uom,
      plannedQuantity: workOrder.plannedQuantity,
      producedQuantity: workOrder.producedQuantity,
      acceptedQuantity: workOrder.acceptedQuantity,
      rejectedQuantity: workOrder.rejectedQuantity,
      scrapQuantity: workOrder.scrapQuantity,
      pendingQuantity: workOrder.pendingQuantity,
      bomId: workOrder.bomId,
      bomCode: workOrder.bomCode,
      routingId: workOrder.routingId,
      routingCode: workOrder.routingCode,
      plannedStartDate: workOrder.plannedStartDate,
      plannedEndDate: workOrder.plannedEndDate,
      actualStartDate: workOrder.actualStartDate,
      actualEndDate: workOrder.actualEndDate,
      requiredByDate: workOrder.requiredByDate,
      workCenterId: workOrder.workCenterId,
      workCenterCode: workOrder.workCenterCode,
      workCenterName: workOrder.workCenterName,
      estimatedMaterialCost: workOrder.estimatedMaterialCost,
      estimatedLaborCost: workOrder.estimatedLaborCost,
      estimatedOverheadCost: workOrder.estimatedOverheadCost,
      customFields: workOrder.customFields,
      estimatedTotalCost: workOrder.estimatedTotalCost,
      actualTotalCost: workOrder.actualTotalCost,
      progressPercentage: workOrder.progressPercentage,
      materialsIssued: workOrder.materialsIssued,
      productionCompleted: workOrder.productionCompleted,
      customerId: workOrder.customerId,
      customerName: workOrder.customerName,
      salesOrderId: workOrder.salesOrderId ?? undefined,
      salesOrderNumber: workOrder.salesOrderNumber ?? undefined,
      projectId: workOrder.projectId ?? undefined,
      projectCode: workOrder.projectCode ?? undefined,
      notes: workOrder.notes,
      createdBy: workOrder.createdBy,
      updatedBy: workOrder.updatedBy,
      createdAt: workOrder.createdAt,
      updatedAt: workOrder.updatedAt,
    };
  }
}

export interface SalesOrderLineForProduction {
  itemId?: string;
  itemCode?: string;
  itemName?: string;
  description?: string;
  specifications?: string;
  quantity: number;
  unit?: string;
  deliveryDate?: string | Date;
  bomId?: string;
}

export interface SalesOrderForProduction {
  orderId: string;
  orderNumber?: string;
  customerId?: string;
  customerName?: string;
  requestedDeliveryDate?: string | Date;
  items: SalesOrderLineForProduction[];
  projectId?: string;
  projectCode?: string;
  createdBy?: string;
}
