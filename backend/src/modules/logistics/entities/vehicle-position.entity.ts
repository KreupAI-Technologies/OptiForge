import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
  Check,
} from 'typeorm';

export enum PositionSource {
  DRIVER_APP = 'driver-app',
  DEVICE = 'device',
  MANUAL = 'manual',
}

/**
 * One GPS fix of a vehicle, as sent by the driver app or a telematics device.
 * A device resends unacknowledged points, so (company, vehicle, recordedAt) is
 * unique and a repeated point is ignored.
 */
@Unique('UQ_logistics_vehicle_positions_point', ['companyId', 'vehicleId', 'recordedAt'])
@Index('IDX_logistics_vehicle_positions_trip', ['tripId', 'recordedAt'])
@Index('IDX_logistics_vehicle_positions_shipment', ['shipmentId', 'recordedAt'])
@Check('CHK_logistics_vehicle_positions_lat', '"latitude" BETWEEN -90 AND 90')
@Check('CHK_logistics_vehicle_positions_lng', '"longitude" BETWEEN -180 AND 180')
@Entity('logistics_vehicle_positions')
export class VehiclePosition {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Owning company; set from the signed-in user, filtered on every read. */
  @Index('IDX_logistics_vehicle_positions_companyId')
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @Column({ type: 'varchar' })
  vehicleId: string;

  @Column({ type: 'varchar', nullable: true })
  tripId: string | null;

  @Column({ type: 'varchar', nullable: true })
  shipmentId: string | null;

  @Column({ type: 'double precision' })
  latitude: number;

  @Column({ type: 'double precision' })
  longitude: number;

  /** km/h */
  @Column({ type: 'double precision', nullable: true })
  speed: number | null;

  /** Degrees clockwise from north, 0-360. */
  @Column({ type: 'double precision', nullable: true })
  heading: number | null;

  /** Metres. */
  @Column({ type: 'double precision', nullable: true })
  accuracy: number | null;

  @Column({ type: 'timestamptz' })
  recordedAt: Date;

  @Column({ type: 'varchar', length: 20, default: PositionSource.DRIVER_APP })
  source: PositionSource;

  @Column({ type: 'varchar', length: 100, nullable: true })
  recordedBy: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  receivedAt: Date;
}
