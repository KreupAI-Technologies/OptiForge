import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DataSource, In, IsNull, Not } from 'typeorm';
import { nextDocumentNumber } from '../../../common/numbering/document-sequence';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { Attachment } from '../../attachments/entities/attachment.entity';
import {
  EscalateExceptionDto,
  IngestPositionsDto,
  PodLineDto,
  ProofOfDeliveryDto,
  ReportExceptionDto,
  ResolveExceptionDto,
} from '../dto/gps-tracking.dto';
import { Shipment, ShipmentStatus } from '../entities/shipment.entity';
import { ShipmentItem } from '../entities/shipment-item.entity';
import { EventSeverity, TrackingEvent, TrackingEventType } from '../entities/tracking-event.entity';
import { Trip, TripStatus } from '../entities/trip.entity';
import { Vehicle } from '../entities/vehicle.entity';
import { PositionSource, VehiclePosition } from '../entities/vehicle-position.entity';
import { RunOncePerSchedule } from '../../../common/jobs/run-once-per-schedule';

/** A fix within this many metres of the destination counts as arrival. */
export const ARRIVAL_RADIUS_METERS = Number(process.env.GPS_ARRIVAL_RADIUS_METERS ?? 300);
/** A running trip with no fix for this long raises a "GPS Silent" exception. */
export const SILENT_AFTER_MINUTES = Number(process.env.GPS_SILENT_AFTER_MINUTES ?? 30);
/** Device clocks drift: a fix up to this far ahead of the server is accepted. */
const FUTURE_TOLERANCE_MS = 2 * 60_000;

export const EXCEPTION_GPS_SILENT = 'GPS Silent';
/** Most fixes a trip or shipment trace returns. */
const TRACE_POINT_LIMIT = 5000;
export const EXCEPTION_ETA_OVERDUE = 'ETA Overdue';
export const EXCEPTION_SHORT_DELIVERY = 'Short Delivery';

const RUNNING_TRIPS = [TripStatus.IN_PROGRESS, TripStatus.DELAYED];
const MOVING_SHIPMENTS = [
  ShipmentStatus.DISPATCHED,
  ShipmentStatus.IN_TRANSIT,
  ShipmentStatus.OUT_FOR_DELIVERY,
];

export type ExceptionStatus = 'Open' | 'Acknowledged' | 'Escalated' | 'Resolved';

/** Great-circle distance in metres. */
export function haversineMeters(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(bLat - aLat);
  const dLng = rad(bLng - aLng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

const num = (v: unknown): number | null =>
  v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v);

const actor = () =>
  TenantContext.current()?.username ?? TenantContext.current()?.userId ?? 'system';

interface Fix {
  latitude: number;
  longitude: number;
  recordedAt: Date;
}

/**
 * GPS tracking: positions from the driver app or a device, latest position per
 * vehicle, traces per trip / shipment, geofence arrival, exception detection
 * (silent GPS, ETA past due) with an acknowledge / escalate / resolve workflow,
 * and proof of delivery.
 */
@Injectable()
export class GpsTrackingService {
  private readonly logger = new Logger(GpsTrackingService.name);

  constructor(private readonly ds: DataSource) {}

  private get positions() {
    return this.ds.getRepository(VehiclePosition);
  }
  private get vehicles() {
    return this.ds.getRepository(Vehicle);
  }
  private get trips() {
    return this.ds.getRepository(Trip);
  }
  private get shipments() {
    return this.ds.getRepository(Shipment);
  }
  private get events() {
    return this.ds.getRepository(TrackingEvent);
  }

  // ---------------------------------------------------------------- ingest

  async ingest(dto: IngestPositionsDto, now: Date = new Date()) {
    const vehicle = await this.vehicles.findOne({ where: { id: dto.vehicleId } });
    if (!vehicle) throw new NotFoundException(`Vehicle ${dto.vehicleId} not found`);

    let trip: Trip | null = null;
    if (dto.tripId) {
      trip = await this.trips.findOne({ where: { id: dto.tripId } });
      if (!trip) throw new NotFoundException(`Trip ${dto.tripId} not found`);
      if (trip.vehicleId !== vehicle.id) {
        throw new BadRequestException(`Trip ${trip.tripNumber} is not run by this vehicle`);
      }
    } else {
      trip = await this.trips.findOne({
        where: { vehicleId: vehicle.id, status: In(RUNNING_TRIPS) },
        order: { actualStartTime: 'DESC' },
      });
    }

    let shipment: Shipment | null = null;
    if (dto.shipmentId) {
      shipment = await this.shipments.findOne({ where: { id: dto.shipmentId } });
      if (!shipment) throw new NotFoundException(`Shipment ${dto.shipmentId} not found`);
    }

    const rejected: Array<{ index: number; reason: string }> = [];
    const byTime = new Map<number, Fix & { speed?: number; heading?: number; accuracy?: number }>();
    dto.points.forEach((p, index) => {
      const at = new Date(p.recordedAt);
      const reason =
        !Number.isFinite(p.latitude) || p.latitude < -90 || p.latitude > 90
          ? 'latitude out of range'
          : !Number.isFinite(p.longitude) || p.longitude < -180 || p.longitude > 180
            ? 'longitude out of range'
            : p.latitude === 0 && p.longitude === 0
              ? 'no fix (0, 0)'
              : Number.isNaN(at.getTime())
                ? 'invalid recordedAt'
                : at.getTime() > now.getTime() + FUTURE_TOLERANCE_MS
                  ? 'recordedAt is in the future'
                  : null;
      if (reason) rejected.push({ index, reason });
      else byTime.set(at.getTime(), { ...p, recordedAt: at });
    });
    const valid = [...byTime.values()].sort(
      (a, b) => a.recordedAt.getTime() - b.recordedAt.getTime(),
    );

    let accepted = 0;
    if (valid.length) {
      const companyId = TenantContext.companyId() ?? vehicle.companyId ?? null;
      const res = await this.positions
        .createQueryBuilder()
        .insert()
        .into(VehiclePosition)
        .values(
          valid.map((p) => ({
            companyId,
            vehicleId: vehicle.id,
            tripId: trip?.id ?? null,
            shipmentId: shipment?.id ?? null,
            latitude: p.latitude,
            longitude: p.longitude,
            speed: p.speed ?? null,
            heading: p.heading ?? null,
            accuracy: p.accuracy ?? null,
            recordedAt: p.recordedAt,
            source: dto.source ?? PositionSource.DRIVER_APP,
            recordedBy: actor(),
          })),
        )
        .orIgnore()
        .returning(['id'])
        .execute();
      accepted = Array.isArray(res.raw) ? res.raw.length : 0;
    }

    const arrivals: string[] = [];
    const latest = valid[valid.length - 1];
    if (latest) {
      if (
        !vehicle.lastLocationUpdateAt ||
        new Date(vehicle.lastLocationUpdateAt) < latest.recordedAt
      ) {
        await this.vehicles.update(vehicle.id, {
          lastKnownLatitude: latest.latitude,
          lastKnownLongitude: latest.longitude,
          lastLocationUpdateAt: latest.recordedAt,
        });
      }
      if (trip) {
        await this.applyToTrip(trip, vehicle, valid, arrivals, now);
      }
      if (shipment && !shipment.arrivedAt) {
        const lat = num(shipment.destinationLatitude);
        const lng = num(shipment.destinationLongitude);
        const hit = lat !== null && lng !== null ? this.firstWithin(valid, lat, lng) : undefined;
        if (hit) {
          await this.markShipmentArrived(shipment, hit, vehicle, trip);
          arrivals.push(shipment.shipmentNumber);
        }
      }
    }

    return {
      accepted,
      duplicates: valid.length - accepted,
      rejected,
      vehicleId: vehicle.id,
      tripId: trip?.id ?? null,
      arrivals,
    };
  }

  private firstWithin(points: Fix[], lat: number, lng: number): Fix | undefined {
    return points.find(
      (p) => haversineMeters(p.latitude, p.longitude, lat, lng) <= ARRIVAL_RADIUS_METERS,
    );
  }

  private async applyToTrip(
    trip: Trip,
    vehicle: Vehicle,
    valid: Fix[],
    arrivals: string[],
    now: Date,
  ) {
    const latest = valid[valid.length - 1];
    const patch: Partial<Trip> = {};
    if (!trip.lastLocationUpdateAt || new Date(trip.lastLocationUpdateAt) < latest.recordedAt) {
      patch.currentLatitude = latest.latitude;
      patch.currentLongitude = latest.longitude;
      patch.lastLocationUpdateAt = latest.recordedAt;
    }
    const dLat = num(trip.destinationLatitude);
    const dLng = num(trip.destinationLongitude);
    const oLat = num(trip.originLatitude);
    const oLng = num(trip.originLongitude);
    if (
      dLat !== null &&
      dLng !== null &&
      oLat !== null &&
      oLng !== null &&
      patch.currentLatitude !== undefined
    ) {
      const total = haversineMeters(oLat, oLng, dLat, dLng);
      const left = haversineMeters(latest.latitude, latest.longitude, dLat, dLng);
      if (total > 0) {
        patch.completionPercentage =
          Math.round(Math.max(0, Math.min(100, (1 - left / total) * 100)) * 100) / 100;
      }
    }
    let hit: Fix | undefined;
    if (!trip.arrivedAt && dLat !== null && dLng !== null) {
      hit = this.firstWithin(valid, dLat, dLng);
      if (hit) {
        patch.arrivedAt = hit.recordedAt;
        patch.completionPercentage = 100;
      }
    }
    if (Object.keys(patch).length) await this.trips.update(trip.id, patch);

    // Fresh positions end a "GPS Silent" exception. A retried or historical
    // batch (fixes older than the silence threshold) does not: the outage
    // is only over when the newest known fix is itself fresh.
    const newestFix = Math.max(
      latest.recordedAt.getTime(),
      trip.lastLocationUpdateAt ? new Date(trip.lastLocationUpdateAt).getTime() : 0,
    );
    const fresh = now.getTime() - newestFix <= SILENT_AFTER_MINUTES * 60_000;
    const silent = fresh
      ? await this.events.find({
          where: {
            tripId: trip.id,
            isException: true,
            isResolved: false,
            exceptionType: EXCEPTION_GPS_SILENT,
          },
        })
      : [];
    for (const e of silent) {
      await this.events.update(e.id, {
        isResolved: true,
        resolvedAt: new Date(),
        resolvedBy: 'system',
        exceptionStatus: 'Resolved',
        resolutionAction: `Positions resumed at ${latest.recordedAt.toISOString()}`,
      });
    }

    if (!hit) return;
    arrivals.push(trip.tripNumber);
    await this.raise({
      eventType: TrackingEventType.CHECKPOINT_REACHED,
      tripId: trip.id,
      checkpointName: 'Destination',
      locationName: trip.destinationName,
      city: trip.destinationCity,
      state: trip.destinationState,
      latitude: hit.latitude,
      longitude: hit.longitude,
      eventTimestamp: hit.recordedAt,
      plannedTimestamp: trip.plannedEndTime,
      delayMinutes: this.lateMinutes(trip.plannedEndTime, hit.recordedAt),
      description: `Trip ${trip.tripNumber} arrived at ${trip.destinationName ?? 'destination'} (GPS geofence)`,
      status: 'Arrived',
      vehicleId: vehicle.id,
      vehicleNumber: vehicle.registrationNumber,
      driverId: trip.driverId,
      isAutomated: true,
      dataSource: 'GPS',
    });
    const onTrip = await this.shipments.find({ where: { tripId: trip.id, arrivedAt: IsNull() } });
    for (const s of onTrip) {
      await this.markShipmentArrived(s, hit, vehicle, trip);
      arrivals.push(s.shipmentNumber);
    }
  }

  private async markShipmentArrived(
    shipment: Shipment,
    hit: Fix,
    vehicle: Vehicle,
    trip: Trip | null,
  ) {
    const patch: Partial<Shipment> = { arrivedAt: hit.recordedAt };
    if (
      shipment.status === ShipmentStatus.DISPATCHED ||
      shipment.status === ShipmentStatus.IN_TRANSIT
    ) {
      patch.status = ShipmentStatus.OUT_FOR_DELIVERY;
    }
    await this.shipments.update(shipment.id, patch);
    shipment.arrivedAt = hit.recordedAt;
    const planned = shipment.estimatedDeliveryDate ?? shipment.plannedDeliveryDate;
    await this.raise({
      eventType: TrackingEventType.OUT_FOR_DELIVERY,
      shipmentId: shipment.id,
      tripId: trip?.id ?? shipment.tripId ?? undefined,
      checkpointName: 'Destination',
      locationName: shipment.destinationName,
      city: shipment.destinationCity,
      state: shipment.destinationState,
      latitude: hit.latitude,
      longitude: hit.longitude,
      eventTimestamp: hit.recordedAt,
      plannedTimestamp: planned,
      delayMinutes: this.lateMinutes(planned, hit.recordedAt),
      description: `Shipment ${shipment.shipmentNumber} arrived at ${shipment.destinationName ?? 'destination'} (GPS geofence)`,
      status: 'Arrived',
      previousStatus: shipment.status,
      vehicleId: vehicle.id,
      vehicleNumber: vehicle.registrationNumber,
      isAutomated: true,
      dataSource: 'GPS',
    });
  }

  private lateMinutes(planned: Date | null | undefined, at: Date): number | undefined {
    if (!planned) return undefined;
    const m = Math.round((at.getTime() - new Date(planned).getTime()) / 60000);
    return m > 0 ? m : 0;
  }

  private async raise(e: Partial<TrackingEvent>): Promise<TrackingEvent> {
    const eventNumber = await nextDocumentNumber(this.events, 'eventNumber', {
      prefix: 'TE-',
      width: 6,
    });
    return this.events.save(
      this.events.create({
        severity: EventSeverity.INFO,
        recordedBy: actor(),
        ...e,
        eventNumber,
      } as TrackingEvent),
    );
  }

  // ------------------------------------------------------------ fleet / trace

  /** Every vehicle with its latest fix and the trip it is running. */
  async fleet(now: Date = new Date()) {
    const vehicles = await this.vehicles.find({ order: { registrationNumber: 'ASC' } });
    if (!vehicles.length) return [];
    const ids = vehicles.map((v) => v.id);
    const latest = await this.positions
      .createQueryBuilder('p')
      .distinctOn(['p.vehicleId'])
      .where('p.vehicleId IN (:...ids)', { ids })
      .orderBy('p.vehicleId')
      .addOrderBy('p.recordedAt', 'DESC')
      .getMany();
    const lastBy = new Map(latest.map((p) => [p.vehicleId, p]));
    const running = await this.trips.find({
      where: { vehicleId: In(ids), status: In(RUNNING_TRIPS) },
      relations: ['driver'],
      order: { actualStartTime: 'DESC' },
    });
    const tripBy = new Map<string, Trip>();
    for (const t of running) if (!tripBy.has(t.vehicleId)) tripBy.set(t.vehicleId, t);

    return vehicles.map((v) => {
      const p = lastBy.get(v.id);
      const t = tripBy.get(v.id);
      const lat = p ? p.latitude : num(v.lastKnownLatitude);
      const lng = p ? p.longitude : num(v.lastKnownLongitude);
      const at = p
        ? p.recordedAt
        : v.lastLocationUpdateAt
          ? new Date(v.lastLocationUpdateAt)
          : null;
      const minutesSinceFix = at
        ? Math.round((now.getTime() - new Date(at).getTime()) / 60000)
        : null;
      return {
        vehicleId: v.id,
        registrationNumber: v.registrationNumber,
        vehicleName: v.vehicleName,
        vehicleType: v.vehicleType,
        vehicleStatus: v.status,
        driverName: t?.driver?.fullName ?? v.currentDriverName ?? null,
        latitude: lat,
        longitude: lng,
        speed: p?.speed ?? null,
        heading: p?.heading ?? null,
        recordedAt: at,
        minutesSinceFix,
        moving: !!p && (p.speed ?? 0) > 3 && minutesSinceFix !== null && minutesSinceFix <= 10,
        silent: !!t && (minutesSinceFix === null || minutesSinceFix > SILENT_AFTER_MINUTES),
        trip: t
          ? {
              id: t.id,
              tripNumber: t.tripNumber,
              status: t.status,
              destinationName: t.destinationName,
              destinationLatitude: num(t.destinationLatitude),
              destinationLongitude: num(t.destinationLongitude),
              plannedEndTime: t.plannedEndTime,
              completionPercentage: num(t.completionPercentage),
              arrivedAt: t.arrivedAt,
            }
          : null,
      };
    });
  }

  async tripTrace(id: string) {
    const trip = await this.trips.findOne({ where: { id }, relations: ['vehicle', 'driver'] });
    if (!trip) throw new NotFoundException(`Trip ${id} not found`);
    const points = await this.tracePoints({ tripId: id });
    const events = await this.events.find({
      where: { tripId: id },
      order: { eventTimestamp: 'ASC' },
    });
    return this.traceOf({
      kind: 'trip',
      id: trip.id,
      number: trip.tripNumber,
      status: trip.status,
      vehicle: trip.vehicle?.registrationNumber ?? null,
      driver: trip.driver?.fullName ?? null,
      origin: {
        name: trip.originName,
        latitude: num(trip.originLatitude),
        longitude: num(trip.originLongitude),
      },
      destination: {
        name: trip.destinationName,
        latitude: num(trip.destinationLatitude),
        longitude: num(trip.destinationLongitude),
      },
      plannedArrival: trip.plannedEndTime,
      arrivedAt: trip.arrivedAt,
      points,
      events,
    });
  }

  async shipmentTrace(id: string) {
    const shipment = await this.shipments.findOne({ where: { id } });
    if (!shipment) throw new NotFoundException(`Shipment ${id} not found`);
    const trip = shipment.tripId
      ? await this.trips.findOne({
          where: { id: shipment.tripId },
          relations: ['vehicle', 'driver'],
        })
      : null;
    const where = trip ? [{ shipmentId: id }, { tripId: trip.id }] : [{ shipmentId: id }];
    const points = await this.tracePoints(where);
    const events = await this.events.find({
      where: { shipmentId: id },
      order: { eventTimestamp: 'ASC' },
    });
    const vehicle =
      trip?.vehicle ??
      (shipment.vehicleId
        ? await this.vehicles.findOne({ where: { id: shipment.vehicleId } })
        : null);
    return this.traceOf({
      kind: 'shipment',
      id: shipment.id,
      number: shipment.shipmentNumber,
      status: shipment.status,
      vehicle: vehicle?.registrationNumber ?? null,
      driver: trip?.driver?.fullName ?? null,
      trip: trip ? { id: trip.id, tripNumber: trip.tripNumber, status: trip.status } : null,
      origin: {
        name: shipment.originName ?? trip?.originName,
        latitude: num(trip?.originLatitude),
        longitude: num(trip?.originLongitude),
      },
      destination: {
        name: shipment.destinationName ?? trip?.destinationName,
        latitude: num(shipment.destinationLatitude) ?? num(trip?.destinationLatitude),
        longitude: num(shipment.destinationLongitude) ?? num(trip?.destinationLongitude),
      },
      plannedArrival: shipment.estimatedDeliveryDate ?? shipment.plannedDeliveryDate,
      arrivedAt: shipment.arrivedAt ?? trip?.arrivedAt ?? null,
      points,
      events,
      shipment,
    });
  }

  /**
   * Up to TRACE_POINT_LIMIT fixes, oldest first. When there are more, the
   * newest ones are kept, so the trace's last point (lastPosition and the
   * remaining distance) is the vehicle's actual latest fix rather than the end
   * of the oldest segment.
   */
  private async tracePoints(where: any): Promise<VehiclePosition[]> {
    const newest = await this.positions.find({
      where,
      order: { recordedAt: 'DESC' },
      take: TRACE_POINT_LIMIT,
    });
    return newest.reverse();
  }

  private traceOf<
    T extends {
      points: VehiclePosition[];
      destination: { latitude: number | null; longitude: number | null };
    },
  >(t: T) {
    let meters = 0;
    for (let i = 1; i < t.points.length; i++) {
      const a = t.points[i - 1];
      const b = t.points[i];
      meters += haversineMeters(a.latitude, a.longitude, b.latitude, b.longitude);
    }
    const last = t.points[t.points.length - 1];
    const dest = t.destination;
    return {
      ...t,
      points: t.points.map((p) => ({
        latitude: p.latitude,
        longitude: p.longitude,
        speed: p.speed,
        heading: p.heading,
        recordedAt: p.recordedAt,
        source: p.source,
      })),
      distanceTravelledKm: Math.round(meters / 10) / 100,
      lastPosition: last
        ? { latitude: last.latitude, longitude: last.longitude, recordedAt: last.recordedAt }
        : null,
      distanceRemainingKm:
        last && dest?.latitude != null && dest?.longitude != null
          ? Math.round(
              haversineMeters(last.latitude, last.longitude, dest.latitude, dest.longitude) / 10,
            ) / 100
          : null,
    };
  }

  // -------------------------------------------------------------- exceptions

  private statusOf(e: TrackingEvent): ExceptionStatus {
    if (e.isResolved) return 'Resolved';
    return (e.exceptionStatus as ExceptionStatus) || 'Open';
  }

  async listExceptions(status?: string) {
    const rows = await this.events.find({
      where: { isException: true },
      order: { eventTimestamp: 'DESC' },
      take: 500,
    });
    const shipmentIds = [...new Set(rows.map((r) => r.shipmentId).filter(Boolean))];
    const tripIds = [...new Set(rows.map((r) => r.tripId).filter(Boolean))];
    const shipments = shipmentIds.length
      ? await this.shipments.find({ where: { id: In(shipmentIds) } })
      : [];
    const trips = tripIds.length
      ? await this.trips.find({ where: { id: In(tripIds) }, relations: ['driver'] })
      : [];
    const sBy = new Map(shipments.map((s) => [s.id, s]));
    const tBy = new Map(trips.map((t) => [t.id, t]));
    return rows
      .map((e) => {
        const s = e.shipmentId ? sBy.get(e.shipmentId) : undefined;
        const t = e.tripId ? tBy.get(e.tripId) : undefined;
        return {
          ...e,
          exceptionStatus: this.statusOf(e),
          shipmentNumber: s?.shipmentNumber ?? null,
          customerName: s?.destinationName ?? null,
          tripNumber: t?.tripNumber ?? null,
          driverName: e.driverName ?? t?.driver?.fullName ?? null,
          driverPhone: t?.driver?.mobileNumber ?? null,
        };
      })
      .filter((e) => !status || status === 'all' || e.exceptionStatus === status);
  }

  async reportException(dto: ReportExceptionDto) {
    if (!dto.shipmentId && !dto.tripId) throw new BadRequestException('Give a shipment or a trip');
    let trip: Trip | null = null;
    let shipment: Shipment | null = null;
    if (dto.shipmentId) {
      shipment = await this.shipments.findOne({ where: { id: dto.shipmentId } });
      if (!shipment) throw new NotFoundException(`Shipment ${dto.shipmentId} not found`);
    }
    if (dto.tripId || shipment?.tripId) {
      trip = await this.trips.findOne({ where: { id: dto.tripId ?? shipment!.tripId } });
      if (dto.tripId && !trip) throw new NotFoundException(`Trip ${dto.tripId} not found`);
    }
    const severity = Object.values(EventSeverity).includes(dto.severity as EventSeverity)
      ? (dto.severity as EventSeverity)
      : EventSeverity.WARNING;
    return this.raise({
      eventType: TrackingEventType.EXCEPTION,
      severity,
      shipmentId: shipment?.id,
      tripId: trip?.id,
      vehicleId: trip?.vehicleId ?? shipment?.vehicleId,
      driverId: trip?.driverId ?? shipment?.driverId,
      latitude: num(trip?.currentLatitude) ?? undefined,
      longitude: num(trip?.currentLongitude) ?? undefined,
      locationName: dto.locationName,
      eventTimestamp: new Date(),
      description: dto.description,
      isException: true,
      exceptionType: dto.exceptionType,
      exceptionReason: dto.description,
      exceptionStatus: 'Open',
      dataSource: 'Manual Entry',
    });
  }

  private async openException(id: string): Promise<TrackingEvent> {
    const e = await this.events.findOne({ where: { id } });
    if (!e || !e.isException) throw new NotFoundException(`Exception ${id} not found`);
    if (e.isResolved) throw new BadRequestException('Exception is already resolved');
    return e;
  }

  private withNote(e: TrackingEvent, label: string, note?: string) {
    if (!note?.trim()) return e.notes;
    const line = `[${new Date().toISOString()}] ${label} by ${actor()}: ${note.trim()}`;
    return e.notes ? `${e.notes}\n${line}` : line;
  }

  async acknowledge(id: string, note?: string) {
    const e = await this.openException(id);
    if (this.statusOf(e) !== 'Open')
      throw new BadRequestException(`Exception is already ${this.statusOf(e)}`);
    e.exceptionStatus = 'Acknowledged';
    e.acknowledgedAt = new Date();
    e.acknowledgedBy = actor();
    e.notes = this.withNote(e, 'Acknowledged', note);
    return this.events.save(e);
  }

  async escalate(id: string, dto: EscalateExceptionDto) {
    const e = await this.openException(id);
    const up: Record<string, EventSeverity> = {
      [EventSeverity.INFO]: EventSeverity.WARNING,
      [EventSeverity.WARNING]: EventSeverity.ERROR,
      [EventSeverity.ERROR]: EventSeverity.CRITICAL,
      [EventSeverity.CRITICAL]: EventSeverity.CRITICAL,
    };
    e.exceptionStatus = 'Escalated';
    e.severity = up[e.severity] ?? EventSeverity.ERROR;
    e.escalatedAt = new Date();
    e.escalatedBy = actor();
    e.escalatedTo = dto.escalatedTo;
    if (!e.acknowledgedAt) {
      e.acknowledgedAt = e.escalatedAt;
      e.acknowledgedBy = e.escalatedBy;
    }
    e.notes = this.withNote(e, `Escalated to ${dto.escalatedTo}`, dto.note ?? '-');
    return this.events.save(e);
  }

  async resolve(id: string, dto: ResolveExceptionDto) {
    const e = await this.openException(id);
    e.isResolved = true;
    e.resolvedAt = new Date();
    e.resolvedBy = actor();
    e.resolutionAction = dto.resolution;
    e.exceptionStatus = 'Resolved';
    return this.events.save(e);
  }

  /**
   * Raises the exceptions GPS data implies for the signed-in company: a
   * running trip with no fix for SILENT_AFTER_MINUTES, and a trip or moving
   * shipment past its planned arrival. One open exception per kind per trip /
   * shipment.
   */
  async scan(now: Date = new Date()) {
    const raised: TrackingEvent[] = [];
    const open = await this.events.find({
      where: {
        isException: true,
        isResolved: false,
        exceptionType: In([EXCEPTION_GPS_SILENT, EXCEPTION_ETA_OVERDUE]),
      },
    });
    const has = (kind: string, key: 'tripId' | 'shipmentId', id: string) =>
      open.some((e) => e.exceptionType === kind && e[key] === id);

    const trips = await this.trips.find({
      where: { status: In(RUNNING_TRIPS) },
      relations: ['vehicle'],
    });
    for (const t of trips) {
      const lastFix = t.lastLocationUpdateAt ?? t.actualStartTime;
      const silentFor = lastFix ? (now.getTime() - new Date(lastFix).getTime()) / 60000 : Infinity;
      if (
        !t.arrivedAt &&
        silentFor > SILENT_AFTER_MINUTES &&
        !has(EXCEPTION_GPS_SILENT, 'tripId', t.id)
      ) {
        raised.push(
          await this.raise({
            eventType: TrackingEventType.EXCEPTION,
            severity: EventSeverity.WARNING,
            tripId: t.id,
            vehicleId: t.vehicleId,
            vehicleNumber: t.vehicle?.registrationNumber,
            driverId: t.driverId,
            latitude: num(t.currentLatitude) ?? undefined,
            longitude: num(t.currentLongitude) ?? undefined,
            eventTimestamp: now,
            description: lastFix
              ? `No GPS position from ${t.vehicle?.registrationNumber ?? 'vehicle'} for ${Math.round(silentFor)} minutes (trip ${t.tripNumber})`
              : `No GPS position received yet for trip ${t.tripNumber}`,
            isException: true,
            exceptionType: EXCEPTION_GPS_SILENT,
            exceptionReason: 'GPS silent',
            exceptionStatus: 'Open',
            isAutomated: true,
            dataSource: 'GPS',
          }),
        );
      }
      const late = t.plannedEndTime ? (this.lateMinutes(t.plannedEndTime, now) ?? 0) : 0;
      if (!t.arrivedAt && late > 0) {
        if (t.status !== TripStatus.DELAYED || t.delayMinutes !== late) {
          await this.trips.update(t.id, {
            status: TripStatus.DELAYED,
            delayMinutes: late,
            isOnTime: false,
          });
        }
        if (!has(EXCEPTION_ETA_OVERDUE, 'tripId', t.id)) {
          raised.push(
            await this.raise({
              eventType: TrackingEventType.DELAYED,
              severity: EventSeverity.WARNING,
              tripId: t.id,
              vehicleId: t.vehicleId,
              vehicleNumber: t.vehicle?.registrationNumber,
              driverId: t.driverId,
              eventTimestamp: now,
              plannedTimestamp: t.plannedEndTime,
              delayMinutes: late,
              description: `Trip ${t.tripNumber} is past its planned arrival at ${t.destinationName} by ${late} minutes`,
              isException: true,
              exceptionType: EXCEPTION_ETA_OVERDUE,
              exceptionReason: 'ETA past due',
              exceptionStatus: 'Open',
              isAutomated: true,
              dataSource: 'GPS',
            }),
          );
        }
      }
    }

    const moving = await this.shipments.find({
      where: { status: In(MOVING_SHIPMENTS), arrivedAt: IsNull() },
    });
    for (const s of moving) {
      const due = s.estimatedDeliveryDate ?? s.plannedDeliveryDate;
      const late = due ? (this.lateMinutes(due, now) ?? 0) : 0;
      if (late > 0 && !has(EXCEPTION_ETA_OVERDUE, 'shipmentId', s.id)) {
        raised.push(
          await this.raise({
            eventType: TrackingEventType.DELAYED,
            severity: EventSeverity.WARNING,
            shipmentId: s.id,
            tripId: s.tripId ?? undefined,
            vehicleId: s.vehicleId ?? undefined,
            eventTimestamp: now,
            plannedTimestamp: due,
            delayMinutes: late,
            description: `Shipment ${s.shipmentNumber} to ${s.destinationName ?? 'customer'} is past its delivery ETA by ${late} minutes`,
            isException: true,
            exceptionType: EXCEPTION_ETA_OVERDUE,
            exceptionReason: 'ETA past due',
            exceptionStatus: 'Open',
            isAutomated: true,
            dataSource: 'GPS',
          }),
        );
      }
    }
    return { raised: raised.length, events: raised };
  }

  /** Every 10 minutes: scan each company that has trips or shipments on the road. */
  @Cron(CronExpression.EVERY_10_MINUTES)
  @RunOncePerSchedule('logistics.sweep')
  async sweep(): Promise<void> {
    try {
      const companies = new Set<string>();
      const t = await this.trips.find({
        select: ['companyId'],
        where: { status: In(RUNNING_TRIPS), companyId: Not(IsNull()) },
      });
      const s = await this.shipments.find({
        select: ['companyId'],
        where: { status: In(MOVING_SHIPMENTS), companyId: Not(IsNull()) },
      });
      for (const r of [...t, ...s]) if (r.companyId) companies.add(r.companyId);
      for (const companyId of companies) {
        await TenantContext.run({ companyId, isSystemAdmin: false, username: 'system' }, () =>
          this.scan(),
        );
      }
    } catch (error: any) {
      this.logger.error(`GPS exception sweep failed: ${error?.message}`);
    }
  }

  // ---------------------------------------------------------- proof of delivery

  async podQueue() {
    const pending = await this.shipments.find({
      where: { status: In(MOVING_SHIPMENTS) },
      order: { plannedDeliveryDate: 'ASC' },
      take: 200,
    });
    const delivered = await this.shipments.find({
      where: { status: In([ShipmentStatus.DELIVERED, ShipmentStatus.PARTIALLY_DELIVERED]) },
      order: { actualDeliveryDate: 'DESC' },
      take: 200,
    });
    return { pending, delivered };
  }

  /**
   * Checks the site count against the shipped quantities. Every line must be
   * counted; nothing can arrive beyond what was shipped. A line received
   * short or damaged makes the delivery partial.
   */
  private async countLines(shipment: Shipment, lines?: PodLineDto[]) {
    if (!lines?.length) return { items: [] as ShipmentItem[], short: [] as string[] };
    const items = await this.ds
      .getRepository(ShipmentItem)
      .find({ where: { shipmentId: shipment.id } });
    const byId = new Map(items.map((i) => [i.id, i]));
    const seen = new Set<string>();
    const short: string[] = [];
    for (const line of lines) {
      const item = byId.get(line.shipmentItemId);
      if (!item)
        throw new BadRequestException(
          `Line ${line.shipmentItemId} is not on shipment ${shipment.shipmentNumber}`,
        );
      if (seen.has(item.id)) throw new BadRequestException(`${item.itemCode} is counted twice`);
      seen.add(item.id);
      const expected = Number(item.shippedQuantity) || Number(item.orderedQuantity) || 0;
      const damaged = line.damagedQuantity ?? 0;
      if (line.deliveredQuantity + damaged > expected) {
        throw new BadRequestException(
          `${item.itemCode}: ${line.deliveredQuantity + damaged} counted but only ${expected} ${item.unit} shipped`,
        );
      }
      item.deliveredQuantity = line.deliveredQuantity;
      item.damagedQuantity = damaged;
      if (line.deliveredQuantity < expected) {
        const missing = expected - line.deliveredQuantity - damaged;
        short.push(
          [
            `${item.itemCode} ${line.deliveredQuantity}/${expected} ${item.unit}`,
            damaged ? `${damaged} damaged` : '',
            missing ? `${missing} missing` : '',
            line.notes ?? '',
          ]
            .filter(Boolean)
            .join(', '),
        );
      }
    }
    const uncounted = items.filter((i) => !seen.has(i.id));
    if (uncounted.length) {
      throw new BadRequestException(
        `Count every line: ${uncounted.map((i) => i.itemCode).join(', ')} not counted`,
      );
    }
    return { items, short };
  }

  async recordPod(id: string, dto: ProofOfDeliveryDto) {
    const shipment = await this.shipments.findOne({ where: { id } });
    if (!shipment) throw new NotFoundException(`Shipment ${id} not found`);
    if (!MOVING_SHIPMENTS.includes(shipment.status)) {
      throw new BadRequestException(
        `Shipment is ${shipment.status}; proof of delivery needs a dispatched shipment`,
      );
    }
    if (shipment.requiresSignature && !dto.signatureAttachmentId) {
      throw new BadRequestException("This shipment requires the recipient's signature");
    }
    const ids = [dto.signatureAttachmentId, ...(dto.photoAttachmentIds ?? [])].filter(
      Boolean,
    ) as string[];
    const files = ids.length
      ? await this.ds.getRepository(Attachment).find({ where: { id: In(ids) } })
      : [];
    const fileBy = new Map(files.map((f) => [f.id, f]));
    for (const a of ids) {
      const f = fileBy.get(a);
      if (!f || f.entityId !== shipment.id)
        throw new BadRequestException(`Attachment ${a} is not a file of this shipment`);
    }
    const count = await this.countLines(shipment, dto.lines);
    const now = new Date();
    const url = (a: string) => `/attachments/${a}/download`;
    const photos = (dto.photoAttachmentIds ?? []).map((a) => ({
      url: url(a),
      description: fileBy.get(a)?.fileName ?? 'Delivery photo',
      uploadedAt: fileBy.get(a)?.createdAt ?? now,
    }));
    const previous = shipment.status;
    Object.assign(shipment, {
      status: count.short.length ? ShipmentStatus.PARTIALLY_DELIVERED : ShipmentStatus.DELIVERED,
      actualDeliveryDate: now,
      deliveredToName: dto.receivedByName,
      deliveredToDesignation: dto.receivedByDesignation ?? null,
      deliverySignatureUrl: dto.signatureAttachmentId ? url(dto.signatureAttachmentId) : null,
      deliveryPhotos: photos,
      deliveryLatitude: dto.latitude ?? null,
      deliveryLongitude: dto.longitude ?? null,
      deliveryRemarks: dto.remarks ?? null,
    });
    if (count.items.length) await this.ds.getRepository(ShipmentItem).save(count.items);
    const saved = await this.shipments.save(shipment);
    const due = shipment.estimatedDeliveryDate ?? shipment.plannedDeliveryDate;
    await this.raise({
      eventType: TrackingEventType.DELIVERED,
      shipmentId: shipment.id,
      tripId: shipment.tripId ?? undefined,
      vehicleId: shipment.vehicleId ?? undefined,
      latitude: dto.latitude,
      longitude: dto.longitude,
      locationName: shipment.destinationName,
      city: shipment.destinationCity,
      state: shipment.destinationState,
      eventTimestamp: now,
      plannedTimestamp: due,
      delayMinutes: this.lateMinutes(due, now),
      description: `Delivered to ${dto.receivedByName}${dto.receivedByDesignation ? ` (${dto.receivedByDesignation})` : ''}`,
      status: ShipmentStatus.DELIVERED,
      previousStatus: previous,
      receivedByName: dto.receivedByName,
      receivedByDesignation: dto.receivedByDesignation,
      signatureUrl: dto.signatureAttachmentId ? url(dto.signatureAttachmentId) : undefined,
      photos,
      notes: dto.remarks,
      dataSource: 'Driver App',
    });
    // A delivery closes the shipment's open ETA exception.
    await this.events.update(
      {
        shipmentId: shipment.id,
        isException: true,
        isResolved: false,
        exceptionType: EXCEPTION_ETA_OVERDUE,
      },
      {
        isResolved: true,
        resolvedAt: now,
        resolvedBy: actor(),
        exceptionStatus: 'Resolved',
        resolutionAction: 'Delivered',
      },
    );
    if (count.short.length) {
      await this.raise({
        eventType: TrackingEventType.EXCEPTION,
        severity: EventSeverity.WARNING,
        shipmentId: shipment.id,
        tripId: shipment.tripId ?? undefined,
        vehicleId: shipment.vehicleId ?? undefined,
        locationName: shipment.destinationName,
        eventTimestamp: now,
        description: `Short or damaged delivery: ${count.short.join('; ')}`,
        isException: true,
        exceptionType: EXCEPTION_SHORT_DELIVERY,
        exceptionReason: count.short.join('; '),
        exceptionStatus: 'Open',
      });
    }
    return saved;
  }
}
