import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, IsNull } from 'typeorm';
import { Driver, DriverStatus } from '../entities/driver.entity';
import {
  Shipment,
  ShipmentMode,
  ShipmentPriority,
  ShipmentStatus,
  ShipmentType,
} from '../entities/shipment.entity';
import { Trip, TripStatus, TripType } from '../entities/trip.entity';
import { Vehicle, VehicleStatus } from '../entities/vehicle.entity';

export type ConsolidationType =
  | 'same_customer'
  | 'same_route'
  | 'same_destination'
  | 'weight_based'
  | 'volume_based';

const CONSOLIDATION_TYPES: ConsolidationType[] = [
  'same_customer',
  'same_route',
  'same_destination',
  'weight_based',
  'volume_based',
];

/** Outbound road shipments that a trip can carry. */
const OUTBOUND_TYPES = [ShipmentType.OUTBOUND, ShipmentType.CUSTOMER_DELIVERY];
/** Not yet on a trip and not yet gone. */
const PENDING_STATUSES = [ShipmentStatus.DRAFT, ShipmentStatus.CONFIRMED];

export interface DeliveryAddress {
  street: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  country: string | null;
  zone: string;
}

/** A pending shipment, in the shape the consolidation screen reads. */
export interface ShipmentOrder {
  id: string;
  orderNumber: string;
  salesOrderId: string | null;
  customerId: string | null;
  customerName: string | null;
  origin: string | null;
  deliveryAddress: DeliveryAddress;
  totalWeight: number;
  totalVolume: number | null;
  totalValue: number | null;
  freightCharges: number;
  estimatedDistance: number | null;
  requiredDeliveryDate: string | null;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  isFragile: boolean;
  requiresRefrigeration: boolean;
  isHazardous: boolean;
  status: string;
}

export interface VehicleOption {
  id: string;
  vehicleCode: string;
  name: string;
  type: string;
  capacityWeight: number;
  capacityVolume: number | null;
}

export interface ConsolidationSuggestion {
  id: string;
  type: ConsolidationType;
  reason: string;
  orders: ShipmentOrder[];
  totalWeight: number;
  totalVolume: number | null;
  totalValue: number | null;
  targetDate: string | null;
  destination: string | null;
  /** Smallest active vehicle that carries the load, or null if none does. */
  vehicle: VehicleOption | null;
  vehicleRecommendation: string | null;
  utilizationPercent: number | null;
  /** Sum of the freight quoted on each shipment if sent alone. */
  currentCost: number;
  /** Average cost of recent completed trips on this vehicle type; null without history. */
  estimatedCost: number | null;
  estimatedSavings: number | null;
  score: number;
  /** Why some shipments in the group were left out (capacity, special handling). */
  warnings: string[];
}

export interface ConsolidateRequest {
  shipmentIds: string[];
  vehicleId: string;
  driverId: string;
  plannedStartTime: string;
  type?: ConsolidationType;
  /** Required when the shipments carry no distance estimate. */
  plannedDistance?: number;
  /** Required when the shipments carry no duration estimate. */
  estimatedDurationMinutes?: number;
  notes?: string;
}

export interface ConsolidatedTrip {
  id: string;
  tripNumber: string;
  type: ConsolidationType | null;
  status: TripStatus;
  vehicleId: string;
  driverId: string;
  totalOrders: number;
  totalWeight: number;
  totalVolume: number | null;
  utilizationPercent: number | null;
  individualFreight: number;
  actualCost: number | null;
  costSavings: number | null;
  plannedStartTime: string;
  plannedEndTime: string;
  stops: Array<{ stopNumber: number; stopName: string; address: string; shipmentId: string }>;
}

export interface ConsolidationReport {
  totalConsolidations: number;
  totalOrdersConsolidated: number;
  /** Savings on completed trips only: individual freight minus actual trip expenses. */
  totalSavings: number;
  completedWithCost: number;
  avgSavingsPercent: number | null;
  avgUtilization: number | null;
  byType: Record<string, number>;
  byStatus: Record<string, number>;
}

const PRIORITY: Record<ShipmentPriority, ShipmentOrder['priority']> = {
  [ShipmentPriority.LOW]: 'low',
  [ShipmentPriority.NORMAL]: 'normal',
  [ShipmentPriority.HIGH]: 'high',
  [ShipmentPriority.URGENT]: 'urgent',
};

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const round = (v: number, dp = 2) => Math.round(v * 10 ** dp) / 10 ** dp;
const day = (d: Date | string | null | undefined) =>
  d ? new Date(d).toISOString().substring(0, 10) : null;

/**
 * Load consolidation over real outbound shipments, vehicles and trips.
 *
 * It used to hold ten invented orders in memory, price every shipment at a
 * flat 500, and pick vehicles from a hard-coded capacity table. Now:
 * - pending orders are outbound road shipments in Draft or Confirmed with no trip;
 * - vehicles are the active fleet with their recorded weight and volume capacity;
 * - current cost is the freight quoted on each shipment, and the consolidated
 *   cost is what recent completed trips on that vehicle type actually cost
 *   (left null when there is no history, rather than guessed);
 * - consolidating creates a real multi-drop trip and links the shipments, and
 *   dispatching starts the trip and marks the shipments dispatched.
 */
@Injectable()
export class ConsolidationService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  // ----------------------------------------------------------------- reads

  async getPendingOrders(): Promise<ShipmentOrder[]> {
    const rows = await this.pendingShipments(this.dataSource.manager);
    return rows.map(toOrder);
  }

  async findConsolidationOpportunities(): Promise<ConsolidationSuggestion[]> {
    const manager = this.dataSource.manager;
    const orders = (await this.pendingShipments(manager)).map(toOrder);
    if (orders.length < 2) {
      return [];
    }

    const fleet = await this.activeFleet(manager);
    const tripCosts = await this.recentTripCostByVehicleType(manager);

    const groups: Array<{ type: ConsolidationType; reason: string; orders: ShipmentOrder[] }> = [];
    const seen = new Set<string>();
    const add = (
      type: ConsolidationType,
      reason: string,
      members: ShipmentOrder[],
      min: number,
    ) => {
      if (members.length < min) {
        return;
      }
      const key = members
        .map((o) => o.id)
        .sort()
        .join(',');
      if (seen.has(key)) {
        return;
      } // same set already suggested under a stronger reason
      seen.add(key);
      groups.push({ type, reason, orders: members });
    };

    for (const [, members] of groupBy(orders, (o) => o.customerId ?? o.customerName)) {
      add(
        'same_customer',
        `${members.length} shipments for ${members[0].customerName ?? 'one customer'}`,
        members,
        2,
      );
    }
    for (const [zone, members] of groupBy(orders, (o) => o.deliveryAddress.zone)) {
      add('same_destination', `${members.length} shipments to ${zone}`, members, 2);
    }
    for (const [date, members] of groupBy(orders, (o) => o.requiredDeliveryDate)) {
      add('same_route', `${members.length} shipments due ${date}`, members, 3);
    }

    const suggestions: ConsolidationSuggestion[] = [];
    for (const g of groups) {
      for (const s of this.buildSuggestions(g.type, g.reason, g.orders, fleet, tripCosts)) {
        suggestions.push(s);
      }
    }
    return suggestions.sort((a, b) => b.score - a.score);
  }

  async getConsolidationReport(): Promise<ConsolidationReport> {
    const trips = await this.dataSource
      .getRepository(Trip)
      .createQueryBuilder('t')
      .leftJoinAndSelect('t.vehicle', 'v')
      .where(`(t."customFields"->>'consolidationType') IS NOT NULL`)
      .getMany();

    const byType: Record<string, number> = {};
    const byStatus: Record<string, number> = {};
    let orders = 0;
    let savings = 0;
    let savingsPctSum = 0;
    let withCost = 0;
    let utilSum = 0;
    let utilCount = 0;

    for (const t of trips) {
      const cf = (t.customFields ?? {}) as Record<string, any>;
      byType[cf.consolidationType] = (byType[cf.consolidationType] ?? 0) + 1;
      byStatus[t.status] = (byStatus[t.status] ?? 0) + 1;
      orders += t.numberOfShipments ?? 0;

      const cap = t.vehicle ? capKg(t.vehicle) : 0;
      const load = toKg(Number(t.loadWeight), t.weightUnit);
      if (cap > 0 && load !== null) {
        utilSum += (load / cap) * 100;
        utilCount++;
      }

      const individual = num(cf.individualFreight);
      const actual = num(t.totalExpenses);
      if (
        t.status === TripStatus.COMPLETED &&
        individual &&
        individual > 0 &&
        actual !== null &&
        actual > 0
      ) {
        savings += individual - actual;
        savingsPctSum += ((individual - actual) / individual) * 100;
        withCost++;
      }
    }

    return {
      totalConsolidations: trips.length,
      totalOrdersConsolidated: orders,
      totalSavings: round(savings),
      completedWithCost: withCost,
      avgSavingsPercent: withCost ? Math.round(savingsPctSum / withCost) : null,
      avgUtilization: utilCount ? Math.round(utilSum / utilCount) : null,
      byType,
      byStatus,
    };
  }

  // ---------------------------------------------------------------- writes

  async consolidateOrders(
    req: ConsolidateRequest,
    user?: { username?: string; id?: string },
  ): Promise<ConsolidatedTrip> {
    const ids = [...new Set(req.shipmentIds ?? [])];
    if (ids.length < 1) {
      throw new BadRequestException('shipmentIds is required');
    }
    if (!req.vehicleId) {
      throw new BadRequestException('vehicleId is required');
    }
    if (!req.driverId) {
      throw new BadRequestException('driverId is required');
    }
    const start = new Date(req.plannedStartTime);
    if (!req.plannedStartTime || Number.isNaN(start.getTime())) {
      throw new BadRequestException('plannedStartTime must be a valid date');
    }
    const type = req.type ?? 'same_route';
    if (!CONSOLIDATION_TYPES.includes(type)) {
      throw new BadRequestException(`type must be one of ${CONSOLIDATION_TYPES.join(', ')}`);
    }
    const actor = user?.username ?? user?.id ?? undefined;

    const tripId = await this.dataSource.transaction(async (m) => {
      const shipments = await m
        .getRepository(Shipment)
        .createQueryBuilder('s')
        .setLock('pessimistic_write')
        .where('s.id IN (:...ids)', { ids })
        .orderBy('s."plannedDeliveryDate"', 'ASC', 'NULLS LAST')
        .addOrderBy('s."shipmentNumber"', 'ASC')
        .getMany();

      const missing = ids.filter((id) => !shipments.some((s) => s.id === id));
      if (missing.length) {
        throw new NotFoundException(`Shipments not found: ${missing.join(', ')}`);
      }
      for (const s of shipments) {
        if (s.tripId) {
          throw new ConflictException(`${s.shipmentNumber} is already on a trip`);
        }
        if (!PENDING_STATUSES.includes(s.status)) {
          throw new ConflictException(
            `${s.shipmentNumber} is ${s.status}; only Draft or Confirmed shipments can be consolidated`,
          );
        }
        if (!OUTBOUND_TYPES.includes(s.shipmentType) || s.shipmentMode !== ShipmentMode.ROAD) {
          throw new BadRequestException(`${s.shipmentNumber} is not an outbound road shipment`);
        }
        if (!s.destinationAddress && !s.destinationCity) {
          throw new BadRequestException(`${s.shipmentNumber} has no delivery address`);
        }
      }

      const vehicle = await m.getRepository(Vehicle).findOne({
        where: { id: req.vehicleId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!vehicle) {
        throw new NotFoundException(`Vehicle ${req.vehicleId} not found`);
      }
      if (vehicle.status !== VehicleStatus.ACTIVE) {
        throw new ConflictException(`Vehicle ${vehicle.vehicleCode} is ${vehicle.status}`);
      }
      const driver = await m.getRepository(Driver).findOne({ where: { id: req.driverId } });
      if (!driver) {
        throw new NotFoundException(`Driver ${req.driverId} not found`);
      }
      if (driver.status !== DriverStatus.ACTIVE) {
        throw new ConflictException(`Driver ${driver.driverCode} is ${driver.status}`);
      }

      // Everything in kg and m3, whatever unit each shipment and the vehicle use.
      let weight = 0;
      let knownVolume = 0;
      let volumeComplete = true;
      for (const s of shipments) {
        const w = toKg(Number(s.totalWeight ?? 0), s.weightUnit);
        if (w === null) {
          throw new BadRequestException(
            `${s.shipmentNumber} has an unknown weight unit "${s.weightUnit}"`,
          );
        }
        weight += w;
        const rawV = num(s.totalVolume);
        if (rawV === null) {
          volumeComplete = false;
          continue;
        }
        const v = toM3(rawV, s.volumeUnit);
        if (v === null) {
          throw new BadRequestException(
            `${s.shipmentNumber} has an unknown volume unit "${s.volumeUnit}"`,
          );
        }
        knownVolume += v;
      }
      const volume = volumeComplete ? knownVolume : null;
      const capW = toKg(Number(vehicle.loadCapacity), vehicle.capacityUnit);
      if (capW === null) {
        throw new BadRequestException(
          `${vehicle.vehicleCode} has an unknown capacity unit "${vehicle.capacityUnit}"`,
        );
      }
      const capV = capM3(vehicle);
      if (weight > capW) {
        throw new BadRequestException(
          `Load ${round(weight, 3)} kg exceeds ${vehicle.vehicleCode} capacity ${round(capW, 3)} kg`,
        );
      }
      // Shipments with no recorded volume don't hide the ones that have one.
      if (capV !== null && knownVolume > capV) {
        throw new BadRequestException(
          `Volume ${round(knownVolume, 3)} m3 exceeds ${vehicle.vehicleCode} capacity ${round(capV, 3)} m3`,
        );
      }

      // Distance and duration come from the shipments' own estimates (the
      // farthest drop bounds the run) unless the planner gives them.
      const distances = shipments
        .map((s) => num(s.estimatedDistance))
        .filter((d): d is number => d !== null);
      const durations = shipments
        .map((s) => num(s.estimatedDurationMinutes))
        .filter((d): d is number => d !== null);
      const plannedDistance =
        num(req.plannedDistance) ?? (distances.length ? Math.max(...distances) : null);
      const duration =
        num(req.estimatedDurationMinutes) ?? (durations.length ? Math.max(...durations) : null);
      if (plannedDistance === null || plannedDistance < 0) {
        throw new BadRequestException(
          'plannedDistance is required: the shipments carry no distance estimate',
        );
      }
      if (duration === null || duration <= 0) {
        throw new BadRequestException(
          'estimatedDurationMinutes is required: the shipments carry no duration estimate',
        );
      }
      const end = new Date(start.getTime() + duration * 60_000);

      const first = shipments[0];
      const last = shipments[shipments.length - 1];
      const stops = shipments.map((s, i) => ({
        stopNumber: i + 1,
        stopName: s.destinationName ?? s.shipmentNumber,
        address: addressLine(s),
        latitude: null as unknown as number,
        longitude: null as unknown as number,
        stopType: 'Delivery',
        plannedArrival: s.plannedDeliveryDate ?? end,
        plannedDeparture: s.plannedDeliveryDate ?? end,
        status: 'Pending',
        notes: s.shipmentNumber,
      }));
      const individualFreight = round(
        shipments.reduce((a, s) => a + Number(s.freightCharges ?? 0), 0),
      );

      const tripNumber = await nextTripNumber(m);
      const trip = await m.getRepository(Trip).save(
        m.getRepository(Trip).create({
          tripNumber,
          tripType: shipments.length > 1 ? TripType.MULTI_DROP : TripType.DELIVERY,
          status: TripStatus.PLANNED,
          vehicleId: vehicle.id,
          driverId: driver.id,
          originName: first.originName ?? 'Origin',
          originAddress:
            first.originAddress ?? [first.originCity, first.originState].filter(Boolean).join(', '),
          originCity: first.originCity,
          originState: first.originState,
          destinationName: last.destinationName ?? last.shipmentNumber,
          destinationAddress: addressLine(last),
          destinationCity: last.destinationCity,
          destinationState: last.destinationState,
          plannedStartTime: start,
          plannedEndTime: end,
          estimatedDurationMinutes: Math.round(duration),
          plannedDistance,
          loadWeight: round(weight, 3),
          weightUnit: 'kg',
          loadVolume: volume === null ? null : round(volume, 3),
          volumeUnit: volume === null ? vehicle.volumeUnit : 'm3',
          numberOfShipments: shipments.length,
          numberOfStops: shipments.length,
          stops,
          notes: req.notes ?? null,
          customFields: { consolidationType: type, individualFreight },
          createdBy: actor ?? null,
        } as Partial<Trip>),
      );

      await m.getRepository(Shipment).update(
        { id: In(shipments.map((s) => s.id)), tripId: IsNull() },
        {
          tripId: trip.id,
          vehicleId: vehicle.id,
          driverId: driver.id,
          status: ShipmentStatus.CONFIRMED,
          updatedBy: actor,
        },
      );
      return trip.id;
    });

    return this.describeTrip(tripId);
  }

  /** Starts a consolidated trip and marks its shipments dispatched. */
  async dispatchConsolidation(
    tripId: string,
    user?: { username?: string; id?: string },
  ): Promise<ConsolidatedTrip> {
    const actor = user?.username ?? user?.id ?? undefined;
    await this.dataSource.transaction(async (m) => {
      const trip = await m
        .getRepository(Trip)
        .findOne({ where: { id: tripId }, lock: { mode: 'pessimistic_write' } });
      if (!trip) {
        throw new NotFoundException(`Trip ${tripId} not found`);
      }
      if (![TripStatus.PLANNED, TripStatus.SCHEDULED].includes(trip.status)) {
        throw new ConflictException(
          `Trip ${trip.tripNumber} is ${trip.status}; only planned trips can be dispatched`,
        );
      }
      const now = new Date();
      await m
        .getRepository(Trip)
        .update(
          { id: trip.id },
          { status: TripStatus.IN_PROGRESS, actualStartTime: now, updatedBy: actor },
        );
      await m
        .getRepository(Shipment)
        .update(
          { tripId: trip.id, status: In(PENDING_STATUSES) },
          { status: ShipmentStatus.DISPATCHED, dispatchedDate: now, updatedBy: actor },
        );
    });
    return this.describeTrip(tripId);
  }

  // --------------------------------------------------------------- helpers

  private pendingShipments(m: EntityManager): Promise<Shipment[]> {
    return m.getRepository(Shipment).find({
      where: {
        shipmentType: In(OUTBOUND_TYPES),
        shipmentMode: ShipmentMode.ROAD,
        status: In(PENDING_STATUSES),
        tripId: IsNull(),
      },
      order: { plannedDeliveryDate: 'ASC', shipmentNumber: 'ASC' },
    });
  }

  private async activeFleet(m: EntityManager): Promise<Vehicle[]> {
    const vehicles = await m
      .getRepository(Vehicle)
      .find({ where: { status: VehicleStatus.ACTIVE } });
    return vehicles.filter((v) => capKg(v) > 0).sort((a, b) => capKg(a) - capKg(b));
  }

  /** Average total expenses of completed trips in the last 180 days, per vehicle type. */
  private async recentTripCostByVehicleType(m: EntityManager): Promise<Map<string, number>> {
    const rows: Array<{ type: string; avg: string }> = await m
      .getRepository(Trip)
      .createQueryBuilder('t')
      .innerJoin('t.vehicle', 'v')
      .select('v."vehicleType"', 'type')
      .addSelect('AVG(t."totalExpenses")', 'avg')
      .where('t.status = :status', { status: TripStatus.COMPLETED })
      .andWhere('t."totalExpenses" > 0')
      .andWhere(`t."plannedStartTime" >= NOW() - INTERVAL '180 days'`)
      .groupBy('v."vehicleType"')
      .getRawMany();
    return new Map(rows.map((r) => [r.type, Number(r.avg)]));
  }

  /**
   * Turns one group into loads. Shipments needing refrigeration or hazardous
   * handling are not mixed with others. When the group is heavier than the
   * largest vehicle, it is packed first-fit by delivery date into several loads.
   */
  private buildSuggestions(
    type: ConsolidationType,
    reason: string,
    orders: ShipmentOrder[],
    fleet: Vehicle[],
    tripCosts: Map<string, number>,
  ): ConsolidationSuggestion[] {
    const warnings: string[] = [];
    const special = orders.filter((o) => o.requiresRefrigeration || o.isHazardous);
    let rest = orders.filter((o) => !special.includes(o));
    if (special.length) {
      warnings.push(
        `${special.map((o) => o.orderNumber).join(', ')} need refrigerated or hazardous handling and were left out`,
      );
    }
    if (rest.length < 2) {
      return [];
    }

    const loads: ShipmentOrder[][] = [];
    if (fleet.length) {
      // A shipment or a load fits when some active vehicle can carry both its
      // weight and its volume (the heaviest-rated vehicle need not be the
      // roomiest).
      const fitsFleet = (weight: number, volume: number): boolean =>
        fleet.some((v) => carries(v, weight, volume));
      const tooBig = rest.filter((o) => !fitsFleet(o.totalWeight, o.totalVolume ?? 0));
      if (tooBig.length) {
        warnings.push(`${tooBig.map((o) => o.orderNumber).join(', ')} fit no active vehicle`);
        rest = rest.filter((o) => !tooBig.includes(o));
      }
      for (const o of rest) {
        const fit = loads.find((l) =>
          fitsFleet(
            sum(l, 'totalWeight') + o.totalWeight,
            sum(l, 'totalVolume') + (o.totalVolume ?? 0),
          ),
        );
        if (fit) {
          fit.push(o);
        } else {
          loads.push([o]);
        }
      }
    } else {
      loads.push(rest);
    }

    return loads
      .filter((l) => l.length >= 2)
      .map((members, i) => {
        const weight = sum(members, 'totalWeight');
        const vols = members.map((o) => o.totalVolume);
        const volume = vols.every((v) => v !== null) ? sum(members, 'totalVolume') : null;
        const values = members.map((o) => o.totalValue);
        const value = values.every((v) => v !== null) ? sum(members, 'totalValue') : null;
        const vehicle =
          fleet.find((v) => carries(v, weight, volume ?? sum(members, 'totalVolume'))) ?? null;

        const currentCost = round(sum(members, 'freightCharges'));
        const estimatedCost =
          vehicle && tripCosts.has(vehicle.vehicleType)
            ? round(tripCosts.get(vehicle.vehicleType)!)
            : null;
        const estimatedSavings =
          estimatedCost !== null && currentCost > 0 ? round(currentCost - estimatedCost) : null;
        const utilization = vehicle ? utilizationOf(weight, volume, vehicle) : null;
        const own = [...warnings];
        if (!vehicle) {
          own.push('No active vehicle can carry this load');
        }
        if (estimatedCost === null) {
          own.push(
            'No completed trips on this vehicle type in the last 180 days to price the load',
          );
        }
        if (currentCost === 0) {
          own.push('No freight quoted on these shipments, so savings cannot be measured');
        }

        const dates = members
          .map((o) => o.requiredDeliveryDate)
          .filter((d): d is string => !!d)
          .sort();
        const zones = [...new Set(members.map((o) => o.deliveryAddress.zone))];
        return {
          id: `${type}:${members
            .map((o) => o.id)
            .sort()
            .join(',')}`,
          type,
          reason: loads.length > 1 ? `${reason} (load ${i + 1} of ${loads.length})` : reason,
          orders: members,
          totalWeight: round(weight, 3),
          totalVolume: volume === null ? null : round(volume, 3),
          totalValue: value === null ? null : round(value),
          targetDate: dates[0] ?? null,
          destination: zones.length === 1 ? zones[0] : `${zones.length} zones`,
          vehicle: vehicle ? toVehicleOption(vehicle) : null,
          vehicleRecommendation: vehicle ? `${vehicle.vehicleName} (${vehicle.vehicleType})` : null,
          utilizationPercent: utilization,
          currentCost,
          estimatedCost,
          estimatedSavings,
          // Rank by measured savings first, then by how many shipments and how full the vehicle is.
          score: round((estimatedSavings ?? 0) + members.length * 10 + (utilization ?? 0)),
          warnings: own,
        };
      });
  }

  private async describeTrip(tripId: string): Promise<ConsolidatedTrip> {
    const trip = await this.dataSource
      .getRepository(Trip)
      .findOne({ where: { id: tripId }, relations: ['vehicle'] });
    if (!trip) {
      throw new NotFoundException(`Trip ${tripId} not found`);
    }
    const cf = (trip.customFields ?? {}) as Record<string, any>;
    const individual = num(cf.individualFreight) ?? 0;
    const actual = num(trip.totalExpenses);
    const completed = trip.status === TripStatus.COMPLETED && actual !== null && actual > 0;
    return {
      id: trip.id,
      tripNumber: trip.tripNumber,
      type: cf.consolidationType ?? null,
      status: trip.status,
      vehicleId: trip.vehicleId,
      driverId: trip.driverId,
      totalOrders: trip.numberOfShipments,
      totalWeight: Number(trip.loadWeight),
      totalVolume: num(trip.loadVolume),
      utilizationPercent: trip.vehicle
        ? utilizationOf(Number(trip.loadWeight), num(trip.loadVolume), trip.vehicle)
        : null,
      individualFreight: individual,
      actualCost: completed ? actual : null,
      costSavings: completed && individual > 0 ? round(individual - (actual as number)) : null,
      plannedStartTime: new Date(trip.plannedStartTime).toISOString(),
      plannedEndTime: new Date(trip.plannedEndTime).toISOString(),
      stops: (trip.stops ?? []).map((s) => ({
        stopNumber: s.stopNumber,
        stopName: s.stopName,
        address: s.address,
        shipmentId: s.notes ?? '',
      })),
    };
  }
}

function toOrder(s: Shipment): ShipmentOrder {
  const city = s.destinationCity ?? null;
  return {
    id: s.id,
    orderNumber: s.shipmentNumber,
    salesOrderId: s.salesOrderId ?? null,
    customerId: s.destinationId ?? null,
    customerName: s.destinationName ?? null,
    origin: s.originName ?? s.originCity ?? null,
    deliveryAddress: {
      street: s.destinationAddress ?? null,
      city,
      state: s.destinationState ?? null,
      postalCode: s.destinationPostalCode ?? null,
      country: s.destinationCountry ?? null,
      // A zone is the city (with state to separate same-named cities); the
      // postal code stands in when the city is missing.
      zone: city
        ? [city, s.destinationState].filter(Boolean).join(', ')
        : s.destinationPostalCode
          ? `PIN ${s.destinationPostalCode}`
          : 'Unknown',
    },
    // In kg and m3; an unknown unit is taken as kg / m3 (createTrip refuses it).
    totalWeight: toKg(Number(s.totalWeight ?? 0), s.weightUnit) ?? Number(s.totalWeight ?? 0),
    totalVolume: toM3(num(s.totalVolume), s.volumeUnit) ?? num(s.totalVolume),
    totalValue: num(s.declaredValue),
    freightCharges: Number(s.freightCharges ?? 0),
    estimatedDistance: num(s.estimatedDistance),
    requiredDeliveryDate: day(s.plannedDeliveryDate),
    priority: PRIORITY[s.priority] ?? 'normal',
    isFragile: !!s.isFragile,
    requiresRefrigeration: !!s.requiresRefrigeration,
    isHazardous: !!s.isHazardous,
    status: s.status,
  };
}

function toVehicleOption(v: Vehicle): VehicleOption {
  return {
    id: v.id,
    vehicleCode: v.vehicleCode,
    name: v.vehicleName,
    type: v.vehicleType,
    capacityWeight: round(capKg(v), 3),
    capacityVolume: capM3(v) === null ? null : round(capM3(v)!, 3),
  };
}

function utilizationOf(weight: number, volume: number | null, v: Vehicle): number {
  const byWeight = (weight / capKg(v)) * 100;
  const capV = capM3(v);
  const byVolume = volume !== null && capV ? (volume / capV) * 100 : 0;
  return Math.round(Math.max(byWeight, byVolume));
}

function addressLine(s: Shipment): string {
  return (
    [s.destinationAddress, s.destinationCity, s.destinationState, s.destinationPostalCode]
      .filter(Boolean)
      .join(', ') || s.shipmentNumber
  );
}

function sum(
  rows: ShipmentOrder[],
  key: 'totalWeight' | 'totalVolume' | 'totalValue' | 'freightCharges',
): number {
  return rows.reduce((a, r) => a + Number(r[key] ?? 0), 0);
}

function groupBy<T>(rows: T[], key: (r: T) => string | null): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const r of rows) {
    const k = key(r);
    if (k === null || k === undefined || k === '' || k === 'Unknown') {
      continue;
    }
    if (!out.has(k)) {
      out.set(k, []);
    }
    out.get(k)!.push(r);
  }
  return out;
}

/** TRP-YYYYMM-NNNNN, allocated under a lock so concurrent calls don't collide. */
async function nextTripNumber(m: EntityManager): Promise<string> {
  const d = new Date();
  const prefix = `TRP-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}-`;
  await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`logistics_trips:${prefix}`]);
  const [row] = await m.query(
    `SELECT MAX(CAST(SUBSTRING("tripNumber" FROM $1::int) AS BIGINT)) AS max
       FROM logistics_trips
      WHERE LEFT("tripNumber", $2::int) = $3 AND SUBSTRING("tripNumber" FROM $1::int) ~ '^[0-9]+$'`,
    [prefix.length + 1, prefix.length, prefix],
  );
  return `${prefix}${String(Number(row?.max ?? 0) + 1).padStart(5, '0')}`;
}

// ---- units --------------------------------------------------------------
// Shipments and vehicles carry their own units; everything is compared in
// kg and m3. An unrecognised unit gives null (callers refuse or skip it).
const KG_PER: Record<string, number> = {
  kg: 1,
  kgs: 1,
  kilogram: 1,
  kilograms: 1,
  g: 0.001,
  gm: 0.001,
  gram: 0.001,
  grams: 0.001,
  t: 1000,
  ton: 1000,
  tons: 1000,
  tonne: 1000,
  tonnes: 1000,
  mt: 1000,
  lb: 0.45359237,
  lbs: 0.45359237,
  pound: 0.45359237,
  pounds: 0.45359237,
  quintal: 100,
};
const M3_PER: Record<string, number> = {
  m3: 1,
  'm³': 1,
  cbm: 1,
  cum: 1,
  'cubic meter': 1,
  'cubic meters': 1,
  'cubic metre': 1,
  'cubic metres': 1,
  l: 0.001,
  ltr: 0.001,
  litre: 0.001,
  liter: 0.001,
  litres: 0.001,
  liters: 0.001,
  cm3: 0.000001,
  cc: 0.000001,
  ft3: 0.028316846592,
  cft: 0.028316846592,
  'cubic feet': 0.028316846592,
  'cubic foot': 0.028316846592,
};

function convert(
  value: number | null,
  unit: string | null | undefined,
  table: Record<string, number>,
  dflt: string,
): number | null {
  if (value === null) {
    return null;
  }
  const factor =
    table[
      String(unit || dflt)
        .trim()
        .toLowerCase()
    ];
  return factor === undefined ? null : value * factor;
}

export function toKg(value: number | null, unit?: string | null): number | null {
  return convert(value, unit, KG_PER, 'kg');
}

export function toM3(value: number | null, unit?: string | null): number | null {
  return convert(value, unit, M3_PER, 'm3');
}

/** Vehicle weight capacity in kg (0 when its unit is unknown, so it is never chosen). */
function capKg(v: Vehicle): number {
  return toKg(Number(v.loadCapacity), v.capacityUnit) ?? 0;
}

/** Vehicle volume capacity in m3, or null when it has none (or an unknown unit). */
function capM3(v: Vehicle): number | null {
  return toM3(num(v.volumeCapacity), v.volumeUnit);
}

/** Can this vehicle carry `weight` kg and `volume` m3 (null volume = unknown)? */
function carries(v: Vehicle, weight: number, volume: number | null): boolean {
  const capV = capM3(v);
  return capKg(v) >= weight && (capV === null || volume === null || capV >= volume);
}
