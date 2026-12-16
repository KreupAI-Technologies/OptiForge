import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Dock doors, yard vehicles and cross-dock operations. These tables used to
 * exist only in prisma/manual/orphan_logistics.sql and were read with raw SQL,
 * so every company saw every row. companyId is filled from the signed-in
 * user's company by the tenant subscriber, and reads are filtered by it.
 */
abstract class YardRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('logistics_dock_doors')
export class DockDoor extends YardRecord {
  @Column({ type: 'varchar', length: 50 })
  doorNo: string;

  @Column({ type: 'varchar', length: 150, nullable: true })
  doorName: string | null;

  @Column({ type: 'varchar', length: 30, default: 'inbound' })
  type: string;

  @Column({ type: 'varchar', length: 30, default: 'available' })
  status: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  currentVehicle: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  carrier: string | null;

  @Column({ type: 'int', default: 0 })
  waitTime: number;

  @Column({ type: 'varchar', length: 150, nullable: true })
  assignedTo: string | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  location: string | null;
}

@Entity('logistics_yard_vehicles')
export class YardVehicle extends YardRecord {
  @Column({ type: 'varchar', length: 50 })
  vehicleNo: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  carrierName: string | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  driverName: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  driverPhone: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  checkInTime: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  parkingSpot: string | null;

  @Column({ type: 'varchar', length: 30, default: 'truck' })
  vehicleType: string;

  @Column({ type: 'varchar', length: 30, default: 'checked-in' })
  status: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  appointmentNo: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  dockAssigned: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  estimatedDeparture: string | null;

  @Column({ type: 'int', default: 0 })
  waitTime: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  trailerNo: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  sealNo: string | null;
}

@Entity('logistics_cross_dock_operations')
export class CrossDockOperation extends YardRecord {
  @Column({ type: 'varchar', length: 50, nullable: true })
  operationNo: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  inboundShipment: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  outboundShipment: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  carrier: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  dockDoor: string | null;

  @Column({ type: 'varchar', length: 30, default: 'receiving' })
  status: string;

  @Column({ type: 'varchar', length: 20, default: 'medium' })
  priority: string;

  @Column({ type: 'int', default: 0 })
  itemCount: number;

  @Column({ type: 'int', default: 0 })
  dwellTime: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  scheduledTime: string | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  assignedTo: string | null;
}
