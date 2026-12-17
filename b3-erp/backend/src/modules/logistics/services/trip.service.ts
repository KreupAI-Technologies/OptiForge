import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Not, Repository } from 'typeorm';
import { advisoryTransactionLock } from '../../../common/numbering';
import { Shipment, ShipmentStatus, Trip, TripStatus } from '../entities';

/** Trips holding their vehicle and driver: released or on the road (late included). */
const RESERVING_TRIPS = [TripStatus.SCHEDULED, TripStatus.IN_PROGRESS, TripStatus.DELAYED];
/** A running trip; GPS tracking marks it Delayed when it passes its planned end. */
const RUNNING_TRIPS = [TripStatus.IN_PROGRESS, TripStatus.DELAYED];
import {
  CreateTripDto,
  UpdateTripDto,
  TripResponseDto,
} from '../dto';

@Injectable()
export class TripService {
  constructor(
    @InjectRepository(Trip)
    private readonly tripRepository: Repository<Trip>,
  ) {}

  async create(createDto: CreateTripDto): Promise<TripResponseDto> {
    const existing = await this.tripRepository.findOne({
      where: { tripNumber: createDto.tripNumber },
    });

    if (existing) {
      throw new BadRequestException(
        `Trip with number ${createDto.tripNumber} already exists`,
      );
    }

    const trip = this.tripRepository.create({
      ...createDto,
      status: TripStatus.PLANNED,
    });

    const saved = await this.tripRepository.save(trip);
    return this.mapToResponseDto(saved);
  }

  async findAll(filters?: any): Promise<TripResponseDto[]> {
    const query = this.tripRepository.createQueryBuilder('trip');

    if (filters?.status) {
      query.andWhere('trip.status = :status', { status: filters.status });
    }

    if (filters?.vehicleId) {
      query.andWhere('trip.vehicleId = :vehicleId', {
        vehicleId: filters.vehicleId,
      });
    }

    if (filters?.driverId) {
      query.andWhere('trip.driverId = :driverId', {
        driverId: filters.driverId,
      });
    }

    query.orderBy('trip.plannedStartTime', 'DESC');
    const trips = await query.getMany();
    return trips.map((t) => this.mapToResponseDto(t));
  }

  async findOne(id: string): Promise<TripResponseDto> {
    const trip = await this.tripRepository.findOne({
      where: { id },
      relations: ['vehicle', 'driver', 'shipments', 'trackingEvents'],
    });

    if (!trip) {
      throw new NotFoundException(`Trip with ID ${id} not found`);
    }

    return this.mapToResponseDto(trip);
  }

  async update(
    id: string,
    updateDto: UpdateTripDto,
  ): Promise<TripResponseDto> {
    const trip = await this.tripRepository.findOne({ where: { id } });

    if (!trip) {
      throw new NotFoundException(`Trip with ID ${id} not found`);
    }

    Object.assign(trip, updateDto);
    const updated = await this.tripRepository.save(trip);
    return this.mapToResponseDto(updated);
  }

  async remove(id: string): Promise<void> {
    const trip = await this.tripRepository.findOne({ where: { id } });

    if (!trip) {
      throw new NotFoundException(`Trip with ID ${id} not found`);
    }

    await this.tripRepository.remove(trip);
  }

  /**
   * Release a planned trip for dispatch. The vehicle and driver must not
   * already be on another scheduled or running trip.
   */
  async scheduleTrip(id: string): Promise<TripResponseDto> {
    // Check and reserve in one transaction holding advisory locks on the
    // vehicle and the driver, so two planners releasing different trips that
    // share either cannot both pass the conflict check.
    const updated = await this.tripRepository.manager.transaction(async (m) => {
      const trips = m.getRepository(Trip);
      const trip = await trips.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!trip) {
        throw new NotFoundException(`Trip with ID ${id} not found`);
      }
      if (trip.status !== TripStatus.PLANNED && trip.status !== TripStatus.ON_HOLD) {
        throw new BadRequestException(`A ${trip.status} trip cannot be scheduled`);
      }
      if (!trip.vehicleId || !trip.driverId) {
        throw new BadRequestException('Assign a vehicle and a driver before scheduling');
      }
      // Sorted, so two releases always take the locks in the same order.
      for (const key of [`logistics_trips:vehicle:${trip.vehicleId}`, `logistics_trips:driver:${trip.driverId}`].sort()) {
        await advisoryTransactionLock(m, key);
      }
      const busy = await trips.findOne({
        where: [
          { id: Not(id), vehicleId: trip.vehicleId, status: In(RESERVING_TRIPS) },
          { id: Not(id), driverId: trip.driverId, status: In(RESERVING_TRIPS) },
        ],
      });
      if (busy) {
        throw new BadRequestException(
          `${busy.vehicleId === trip.vehicleId ? 'The vehicle' : 'The driver'} is already on trip ${busy.tripNumber} (${busy.status})`,
        );
      }
      trip.status = TripStatus.SCHEDULED;
      return trips.save(trip);
    });
    return this.mapToResponseDto(updated);
  }

  /**
   * Start a scheduled trip. Its linked shipments (a consolidated trip) are
   * dispatched in the same transaction, as ConsolidationService does, so they
   * enter the delivery-confirmation queue.
   */
  async startTrip(id: string): Promise<TripResponseDto> {
    const updated = await this.tripRepository.manager.transaction(async (m) => {
      const trips = m.getRepository(Trip);
      const trip = await trips.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });

      if (!trip) {
        throw new NotFoundException(`Trip with ID ${id} not found`);
      }

      if (trip.status !== TripStatus.SCHEDULED) {
        throw new BadRequestException('Only scheduled trips can be started');
      }

      const now = new Date();
      trip.status = TripStatus.IN_PROGRESS;
      trip.actualStartTime = now;
      const saved = await trips.save(trip);
      await m
        .getRepository(Shipment)
        .update(
          { tripId: trip.id, status: In([ShipmentStatus.DRAFT, ShipmentStatus.CONFIRMED]) },
          { status: ShipmentStatus.DISPATCHED, dispatchedDate: now },
        );
      return saved;
    });
    return this.mapToResponseDto(updated);
  }

  async completeTrip(id: string): Promise<TripResponseDto> {
    const trip = await this.tripRepository.findOne({ where: { id } });

    if (!trip) {
      throw new NotFoundException(`Trip with ID ${id} not found`);
    }

    // A late trip (Delayed, set automatically by GPS tracking) is still running.
    if (!RUNNING_TRIPS.includes(trip.status)) {
      throw new BadRequestException('Only in-progress or delayed trips can be completed');
    }

    trip.status = TripStatus.COMPLETED;
    trip.actualEndTime = new Date();
    trip.isDeliveryConfirmed = true;

    // Calculate actual duration
    if (trip.actualStartTime) {
      const duration = trip.actualEndTime.getTime() - trip.actualStartTime.getTime();
      trip.actualDurationMinutes = Math.floor(duration / 60000);
    }

    const updated = await this.tripRepository.save(trip);
    return this.mapToResponseDto(updated);
  }

  async cancelTrip(id: string, reason: string): Promise<TripResponseDto> {
    const trip = await this.tripRepository.findOne({ where: { id } });

    if (!trip) {
      throw new NotFoundException(`Trip with ID ${id} not found`);
    }

    if (trip.status === TripStatus.COMPLETED || trip.status === TripStatus.CANCELLED) {
      throw new BadRequestException(`A ${trip.status} trip cannot be cancelled`);
    }
    trip.status = TripStatus.CANCELLED;
    trip.cancellationReason = reason;

    const updated = await this.tripRepository.save(trip);
    return this.mapToResponseDto(updated);
  }

  async updateLocation(
    id: string,
    latitude: number,
    longitude: number,
  ): Promise<TripResponseDto> {
    const trip = await this.tripRepository.findOne({ where: { id } });

    if (!trip) {
      throw new NotFoundException(`Trip with ID ${id} not found`);
    }

    trip.currentLatitude = latitude;
    trip.currentLongitude = longitude;
    trip.lastLocationUpdateAt = new Date();

    const updated = await this.tripRepository.save(trip);
    return this.mapToResponseDto(updated);
  }

  async getTripTracking(id: string): Promise<any> {
    const trip = await this.tripRepository.findOne({
      where: { id },
      relations: ['trackingEvents', 'vehicle', 'driver'],
    });

    if (!trip) {
      throw new NotFoundException(`Trip with ID ${id} not found`);
    }

    return {
      tripNumber: trip.tripNumber,
      status: trip.status,
      vehicle: trip.vehicle?.registrationNumber,
      driver: trip.driver?.fullName,
      currentLocation: trip.currentLatitude
        ? `${trip.currentLatitude}, ${trip.currentLongitude}`
        : 'N/A',
      completionPercentage: trip.completionPercentage || 0,
      trackingEvents: trip.trackingEvents || [],
    };
  }

  private mapToResponseDto(trip: Trip): TripResponseDto {
    return {
      ...trip,
    } as TripResponseDto;
  }
}
