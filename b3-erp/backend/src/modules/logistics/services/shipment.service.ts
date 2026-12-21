import { randomUUID } from 'crypto';
import { Optional } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { nextDocumentNumber } from '../../../common/numbering';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { Company } from '../../core/entities/company.entity';
import { ShipmentEventPayload, WorkflowEventType } from '../../workflow/events/event-types';
import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { TransportCompany } from '../entities/transport-company.entity';
import { Vehicle } from '../entities/vehicle.entity';
import { Driver } from '../entities/driver.entity';
import { buildShipmentTimeline } from './shipment-timeline';
import { EventSeverity, TrackingEvent, TrackingEventType } from '../entities/tracking-event.entity';
import { deliveryAnalytics, DeliveryFilter, DeliveryShipment } from './delivery-analytics';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Shipment, ShipmentStatus, ShipmentItem } from '../entities';
import { CreateShipmentDto, UpdateShipmentDto, ShipmentResponseDto } from '../dto';

/** Sum of the booking charges (freight, insurance, packaging, handling, other). */
export function shipmentChargesTotal(c: {
  freightCharges?: number;
  insuranceCharges?: number;
  packagingCharges?: number;
  handlingCharges?: number;
  otherCharges?: number;
}): number {
  const parts = [
    c.freightCharges,
    c.insuranceCharges,
    c.packagingCharges,
    c.handlingCharges,
    c.otherCharges,
  ];
  return Math.round(parts.reduce<number>((s, v) => s + (Number(v) || 0), 0) * 100) / 100;
}

@Injectable()
export class ShipmentService {
  constructor(
    @InjectRepository(Shipment)
    private readonly shipmentRepository: Repository<Shipment>,
    @InjectRepository(ShipmentItem)
    private readonly shipmentItemRepository: Repository<ShipmentItem>,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  /** Delivery performance for the analytics screen (see delivery-analytics.ts). */
  async deliveryAnalytics(days: number, filter: DeliveryFilter = {}) {
    const span = Math.max(1, days);
    // The trend needs six months; the comparison needs two periods.
    const lookbackDays = Math.max(span * 2, 186);
    const since = new Date(Date.now() - lookbackDays * 86_400_000);
    const rows = await this.shipmentRepository
      .createQueryBuilder('s')
      .where(
        '(s.dispatchedDate >= :since OR (s.dispatchedDate IS NULL AND s.plannedDeliveryDate >= :since))',
        { since },
      )
      .getMany();
    return deliveryAnalytics(rows as unknown as DeliveryShipment[], span, filter);
  }

  /**
   * Writes the tracking event for a status change, so the shipment's timeline
   * is built from what happened and when (see shipment-timeline.ts).
   */
  private async recordEvent(
    shipment: Shipment,
    eventType: TrackingEventType,
    previousStatus: string | null,
    description: string,
    locationName?: string | null,
  ): Promise<void> {
    const repo = this.shipmentRepository.manager.getRepository(TrackingEvent);
    const ctx = TenantContext.current();
    const eventNumber = await nextDocumentNumber(repo, 'eventNumber', { prefix: 'TE-', width: 6 });
    await repo.save(
      repo.create({
        eventNumber,
        eventType,
        severity:
          eventType === TrackingEventType.CANCELLED ? EventSeverity.WARNING : EventSeverity.INFO,
        shipmentId: shipment.id,
        locationName: locationName ?? undefined,
        eventTimestamp: new Date(),
        description,
        status: shipment.status,
        previousStatus: previousStatus ?? undefined,
        vehicleId: shipment.vehicleId ?? undefined,
        driverId: shipment.driverId ?? undefined,
        recordedBy: ctx?.username ?? ctx?.userId ?? 'system',
        dataSource: 'Status change',
      } as Partial<TrackingEvent>),
    );
  }

  /** The carrier's name for a transport company id (400 when it doesn't exist). */
  private async carrierName(transportCompanyId?: string | null): Promise<string | undefined> {
    if (!transportCompanyId) return undefined;
    const carrier = await this.shipmentRepository.manager.findOne(TransportCompany, {
      where: { id: transportCompanyId },
    });
    if (!carrier) throw new BadRequestException(`Unknown carrier ${transportCompanyId}`);
    return carrier.companyName;
  }

  async create(createDto: CreateShipmentDto): Promise<ShipmentResponseDto> {
    if (createDto.shipmentNumber) {
      const existing = await this.shipmentRepository.findOne({
        where: { shipmentNumber: createDto.shipmentNumber },
      });
      if (existing) {
        throw new BadRequestException(
          `Shipment with number ${createDto.shipmentNumber} already exists`,
        );
      }
    }

    // Shipping from ourselves: the origin is the company unless the caller names one.
    if (!createDto.originName || !createDto.originAddress) {
      const companyId = TenantContext.current()?.companyId;
      const company = companyId
        ? await this.shipmentRepository.manager
            .getRepository(Company)
            .findOne({ where: { id: companyId } })
        : null;
      createDto = {
        ...createDto,
        originType: createDto.originType ?? 'Company',
        originName: createDto.originName || company?.name,
        originAddress: createDto.originAddress || company?.address,
      };
    }

    const shipment = this.shipmentRepository.create({
      ...createDto,
      totalAmount: shipmentChargesTotal(createDto),
      transportCompanyName: await this.carrierName(createDto.transportCompanyId),
      createdBy: TenantContext.current()?.username ?? TenantContext.current()?.userId,
      shipmentNumber:
        createDto.shipmentNumber ||
        (await nextDocumentNumber(this.shipmentRepository, 'shipmentNumber', {
          prefix: 'SHP-',
          width: 5,
        })),
      status: ShipmentStatus.DRAFT,
    });

    const saved = await this.shipmentRepository.save(shipment);
    await this.recordEvent(
      saved,
      TrackingEventType.SHIPMENT_CREATED,
      null,
      'Shipment created',
      saved.originName,
    );
    return this.mapToResponseDto(saved);
  }

  async findAll(filters?: any): Promise<ShipmentResponseDto[]> {
    const query = this.shipmentRepository.createQueryBuilder('shipment');

    if (filters?.status) {
      query.andWhere('shipment.status = :status', { status: filters.status });
    }

    if (filters?.shipmentType) {
      query.andWhere('shipment.shipmentType = :type', {
        type: filters.shipmentType,
      });
    }

    if (filters?.originCity) {
      query.andWhere('shipment.originCity = :city', {
        city: filters.originCity,
      });
    }

    if (filters?.projectId) {
      query.andWhere('shipment.projectId = :projectId', { projectId: filters.projectId });
    }

    if (filters?.transportCompanyId) {
      query.andWhere('shipment.transportCompanyId = :carrierId', {
        carrierId: filters.transportCompanyId,
      });
    }

    if (filters?.destinationCity) {
      query.andWhere('shipment.destinationCity = :city', {
        city: filters.destinationCity,
      });
    }

    query.leftJoinAndSelect('shipment.items', 'items');
    query.orderBy('shipment.createdAt', 'DESC');
    const shipments = await query.getMany();
    return shipments.map((s) => this.mapToResponseDto(s));
  }

  // Loading jobs for the logistics loading page. Aggregates shipments (+ items)
  // into loading-job records with a derived packing checklist.
  async getLoadingJobs(): Promise<
    Array<{
      id: string;
      woNumber: string;
      productName: string;
      quantity: number;
      packingComplete: boolean;
      status: 'Pending' | 'Loading' | 'Loaded' | 'Dispatched';
      loadingSupervisor: string;
      loadingDate?: string;
      dispatchBillNumber?: string;
      checklist: { id: string; item: string; checked: boolean }[];
    }>
  > {
    const shipments = await this.shipmentRepository.find({
      relations: ['items'],
      order: { createdAt: 'DESC' },
      take: 100,
    });

    const mapStatus = (s: ShipmentStatus): 'Pending' | 'Loading' | 'Loaded' | 'Dispatched' => {
      switch (s) {
        case ShipmentStatus.DRAFT:
          return 'Pending';
        case ShipmentStatus.CONFIRMED:
          return 'Loading';
        case ShipmentStatus.DISPATCHED:
        case ShipmentStatus.IN_TRANSIT:
        case ShipmentStatus.OUT_FOR_DELIVERY:
        case ShipmentStatus.DELIVERED:
          return 'Dispatched';
        default:
          return 'Pending';
      }
    };

    const checklistItems = [
      'All items packed and labeled',
      'Dispatch bill generated',
      'Crates properly sealed',
      'Fragile items marked',
      'Load secured in vehicle',
      'Photos taken',
      'Supervisor signature',
    ];

    return shipments.map((s) => {
      const status = mapStatus(s.status);
      const done = status === 'Dispatched';
      const inProgress = status === 'Loading';
      const items = Array.isArray(s.items) ? s.items : [];
      const firstItem = items[0];
      const qty = items.reduce(
        (sum, it) => sum + Number(it.shippedQuantity || it.orderedQuantity || 0),
        0,
      );
      return {
        id: s.id,
        woNumber: s.referenceNumber || s.shipmentNumber || '',
        productName: firstItem?.itemName || `${items.length} item(s)`,
        quantity: qty,
        packingComplete: done || inProgress,
        status,
        loadingSupervisor: (s as any).createdBy || 'Unassigned',
        loadingDate: s.updatedAt ? new Date(s.updatedAt).toISOString().slice(0, 10) : undefined,
        dispatchBillNumber: done ? s.shipmentNumber : undefined,
        checklist: checklistItems.map((item, idx) => ({
          id: String(idx + 1),
          item,
          checked: done ? true : inProgress ? idx < 3 : false,
        })),
      };
    });
  }

  async findOne(id: string): Promise<ShipmentResponseDto> {
    const shipment = await this.shipmentRepository.findOne({
      where: { id },
      relations: ['items'],
    });

    if (!shipment) {
      throw new NotFoundException(`Shipment with ID ${id} not found`);
    }

    // The detail screen shows who is driving what; resolve the ids to names.
    const [vehicle, driver] = await Promise.all([
      shipment.vehicleId
        ? this.shipmentRepository.manager.findOne(Vehicle, { where: { id: shipment.vehicleId } })
        : null,
      shipment.driverId
        ? this.shipmentRepository.manager.findOne(Driver, { where: { id: shipment.driverId } })
        : null,
    ]);
    return {
      ...this.mapToResponseDto(shipment),
      vehicleNumber: vehicle?.registrationNumber ?? null,
      driverName: driver ? [driver.firstName, driver.lastName].filter(Boolean).join(' ') : null,
      driverPhone: driver?.mobileNumber ?? null,
    } as ShipmentResponseDto;
  }

  async update(id: string, updateDto: UpdateShipmentDto): Promise<ShipmentResponseDto> {
    const shipment = await this.shipmentRepository.findOne({ where: { id } });

    if (!shipment) {
      throw new NotFoundException(`Shipment with ID ${id} not found`);
    }

    const { items, ...fields } = updateDto;
    const editableLines = [ShipmentStatus.DRAFT, ShipmentStatus.CONFIRMED];
    if (items !== undefined && !editableLines.includes(shipment.status)) {
      throw new BadRequestException(`The goods of a ${shipment.status} shipment can't be changed`);
    }
    Object.assign(shipment, fields);
    if (fields.transportCompanyId !== undefined) {
      shipment.transportCompanyName = (await this.carrierName(fields.transportCompanyId)) as string;
    }
    shipment.totalAmount = shipmentChargesTotal(shipment);

    // Lines are replaced as a whole (the form sends the full list).
    const updated = await this.shipmentRepository.manager.transaction(async (em) => {
      const saved = await em.save(Shipment, shipment);
      if (items !== undefined) {
        await em.delete(ShipmentItem, { shipmentId: id });
        if (items.length) {
          await em.save(
            ShipmentItem,
            items.map((i) => em.create(ShipmentItem, { ...i, shipmentId: id })),
          );
        }
      }
      return saved;
    });
    return this.mapToResponseDto(updated);
  }

  async remove(id: string): Promise<void> {
    const shipment = await this.shipmentRepository.findOne({ where: { id } });

    if (!shipment) {
      throw new NotFoundException(`Shipment with ID ${id} not found`);
    }

    if (shipment.status !== ShipmentStatus.DRAFT && shipment.status !== ShipmentStatus.CANCELLED) {
      throw new BadRequestException('Cannot delete non-draft shipment');
    }

    await this.shipmentRepository.remove(shipment);
  }

  // Special Operations
  /** Draft -> Confirmed: the step a draft needs before it can be dispatched. */
  async confirm(id: string): Promise<ShipmentResponseDto> {
    const shipment = await this.shipmentRepository.findOne({ where: { id } });
    if (!shipment) {
      throw new NotFoundException(`Shipment with ID ${id} not found`);
    }
    if (shipment.status !== ShipmentStatus.DRAFT) {
      throw new BadRequestException('Only draft shipments can be confirmed');
    }
    const res = await this.shipmentRepository.update(
      { id, status: ShipmentStatus.DRAFT },
      { status: ShipmentStatus.CONFIRMED },
    );
    if (!res.affected) {
      throw new BadRequestException('The shipment changed meanwhile; reload and try again');
    }
    shipment.status = ShipmentStatus.CONFIRMED;
    await this.recordEvent(
      shipment,
      TrackingEventType.PICKUP_SCHEDULED,
      ShipmentStatus.DRAFT,
      'Shipment confirmed, ready for pickup',
      shipment.originName,
    );
    return this.mapToResponseDto(shipment);
  }

  async dispatch(id: string): Promise<ShipmentResponseDto> {
    const shipment = await this.shipmentRepository.findOne({ where: { id } });

    if (!shipment) {
      throw new NotFoundException(`Shipment with ID ${id} not found`);
    }

    // A draft is confirmed by dispatching it: loading it onto a vehicle is the confirmation.
    if (shipment.status !== ShipmentStatus.CONFIRMED && shipment.status !== ShipmentStatus.DRAFT) {
      throw new BadRequestException(`A ${shipment.status} shipment can't be dispatched`);
    }

    const previous = shipment.status;
    shipment.status = ShipmentStatus.DISPATCHED;
    shipment.dispatchedDate = new Date();
    const updated = await this.shipmentRepository.save(shipment);
    await this.recordEvent(
      updated,
      TrackingEventType.DISPATCHED,
      previous,
      'Dispatched from origin',
      updated.originName,
    );
    this.announce(WorkflowEventType.SHIPMENT_DISPATCHED, updated);
    return this.mapToResponseDto(updated);
  }

  async markInTransit(id: string): Promise<ShipmentResponseDto> {
    const shipment = await this.shipmentRepository.findOne({ where: { id } });

    if (!shipment) {
      throw new NotFoundException(`Shipment with ID ${id} not found`);
    }

    if (shipment.status !== ShipmentStatus.DISPATCHED) {
      throw new BadRequestException(
        `A ${shipment.status} shipment can't be marked in transit; dispatch it first`,
      );
    }
    const previous = shipment.status;
    shipment.status = ShipmentStatus.IN_TRANSIT;
    const updated = await this.shipmentRepository.save(shipment);
    await this.recordEvent(
      updated,
      TrackingEventType.IN_TRANSIT,
      previous,
      'On the way to destination',
    );
    return this.mapToResponseDto(updated);
  }

  async markDelivered(id: string, deliveryDetails: any): Promise<ShipmentResponseDto> {
    const shipment = await this.shipmentRepository.findOne({ where: { id } });

    if (!shipment) {
      throw new NotFoundException(`Shipment with ID ${id} not found`);
    }

    const deliverable = [
      ShipmentStatus.DISPATCHED,
      ShipmentStatus.IN_TRANSIT,
      ShipmentStatus.OUT_FOR_DELIVERY,
      ShipmentStatus.PARTIALLY_DELIVERED,
    ];
    if (!deliverable.includes(shipment.status)) {
      throw new BadRequestException(
        `A ${shipment.status} shipment can't be marked delivered; dispatch it first`,
      );
    }

    const previous = shipment.status;
    shipment.status = ShipmentStatus.DELIVERED;
    shipment.actualDeliveryDate = new Date();
    shipment.deliveredToName = deliveryDetails?.deliveredToName;
    shipment.deliveryRemarks = deliveryDetails?.remarks;

    const updated = await this.shipmentRepository.save(shipment);
    await this.recordEvent(
      updated,
      TrackingEventType.DELIVERED,
      previous,
      updated.deliveredToName ? `Delivered to ${updated.deliveredToName}` : 'Delivered',
      updated.destinationName,
    );
    this.announce(WorkflowEventType.SHIPMENT_DELIVERED, updated);
    return this.mapToResponseDto(updated);
  }

  /**
   * Resolve a shipment for a project/work-order and mark it delivered.
   *
   * Delivery-confirmation flow: the frontend knows a project (woNumber /
   * projectCode) but not necessarily a shipment id. This resolves the linked
   * shipment (explicit shipmentId wins; otherwise match on referenceNumber or
   * shipmentNumber) and reuses the existing markDelivered logic.
   */
  async deliverByProject(params: {
    shipmentId?: string;
    woNumber?: string;
    deliveryDetails?: any;
  }): Promise<ShipmentResponseDto> {
    const { shipmentId, woNumber, deliveryDetails } = params;

    let shipment: Shipment | null = null;

    if (shipmentId) {
      shipment = await this.shipmentRepository.findOne({
        where: { id: shipmentId },
      });
    } else if (woNumber) {
      shipment = await this.shipmentRepository.findOne({
        where: [{ referenceNumber: woNumber }, { shipmentNumber: woNumber }],
        order: { createdAt: 'DESC' },
      });
    }

    if (!shipment) {
      throw new NotFoundException(
        shipmentId
          ? `Shipment with ID ${shipmentId} not found`
          : `No shipment linked to work order ${woNumber ?? '(unspecified)'}`,
      );
    }

    return this.markDelivered(shipment.id, deliveryDetails ?? {});
  }

  async cancel(id: string, reason: string): Promise<ShipmentResponseDto> {
    const shipment = await this.shipmentRepository.findOne({ where: { id } });

    if (!shipment) {
      throw new NotFoundException(`Shipment with ID ${id} not found`);
    }

    if (shipment.status === ShipmentStatus.DELIVERED) {
      throw new BadRequestException('Cannot cancel delivered shipment');
    }

    const previous = shipment.status;
    shipment.status = ShipmentStatus.CANCELLED;
    shipment.cancellationReason = reason;

    const updated = await this.shipmentRepository.save(shipment);
    await this.recordEvent(
      updated,
      TrackingEventType.CANCELLED,
      previous,
      reason ? `Cancelled: ${reason}` : 'Cancelled',
    );
    return this.mapToResponseDto(updated);
  }

  /** Tracking events and the milestone timeline built from them. */
  async getShipmentTracking(id: string) {
    const shipment = await this.shipmentRepository.findOne({ where: { id } });
    if (!shipment) {
      throw new NotFoundException(`Shipment with ID ${id} not found`);
    }
    const events = await this.shipmentRepository.manager.getRepository(TrackingEvent).find({
      where: { shipmentId: id },
      order: { eventTimestamp: 'ASC' },
      take: 500,
    });
    const timeline = buildShipmentTimeline(shipment, events);
    return {
      shipmentNumber: shipment.shipmentNumber,
      status: shipment.status,
      origin: shipment.originName,
      destination: shipment.destinationName,
      ...timeline,
      trackingEvents: timeline.events,
    };
  }

  async getShipmentsByStatus(status: ShipmentStatus): Promise<any[]> {
    const shipments = await this.shipmentRepository.find({
      where: { status },
      order: { createdAt: 'DESC' },
    });

    return shipments.map((s) => this.mapToResponseDto(s));
  }

  /** Tells the sales order (and order tracking) that its goods left or arrived. */
  private announce(type: WorkflowEventType, s: Shipment): void {
    if (!this.events) return;
    const payload: Partial<ShipmentEventPayload> = {
      eventId: randomUUID(),
      timestamp: new Date(),
      tenantId: s.companyId ?? undefined,
      userId: TenantContext.current()?.userId ?? undefined,
      shipmentId: s.id,
      shipmentNumber: s.shipmentNumber,
      orderId: s.salesOrderId,
      orderNumber: s.referenceNumber,
      customerId: s.destinationId,
      customerName: s.destinationName,
      deliveryAddress: s.destinationAddress,
      carrier: s.transportCompanyName,
      trackingNumber: s.trackingNumber,
      estimatedDelivery: s.plannedDeliveryDate,
      actualDelivery: s.actualDeliveryDate,
      status: s.status,
    };
    this.events.emit(type, payload);
    // Same envelope the EventBus sends: the live feed and notification rules listen to it.
    this.events.emit('workflow.event', {
      type,
      payload,
      companyId: s.companyId ?? TenantContext.companyId() ?? null,
    });
  }

  private mapToResponseDto(shipment: Shipment): ShipmentResponseDto {
    return {
      ...shipment,
    } as ShipmentResponseDto;
  }
}
