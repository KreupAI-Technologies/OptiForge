import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Project } from '../../project/entities/project.entity';
import { ExtraFields } from '../../../common/validation/extra-fields';

export enum DispatchStatus {
  LOADING = 'loading',
  DISPATCHED = 'dispatched',
  IN_TRANSIT = 'in_transit',
  DELIVERED = 'delivered',
}

@ExtraFields(
  'projectName',
  'dispatchNumber',
  'dispatchDate',
  'priority',
  'destinationType',
  'customerName',
  'contactPerson',
  'contactPhone',
  'address',
  'city',
  'state',
  'pincode',
  'deliveryInstructions',
  'items',
  'totalWeight',
  'totalVolume',
  'transportMode',
  'vehicleType',
  'transportPartner',
  'estimatedDepartureTime',
  'estimatedArrivalTime',
  'invoiceNumber',
  'ewayBillNumber',
  'packingSlipNumber',
  'insuranceDetails',
  'remarks',
)
@Entity('dispatch_records')
export class DispatchRecord {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'project_id' })
  projectId: string;

  @ManyToOne(() => Project)
  @JoinColumn({ name: 'project_id' })
  project: Project;

  @Column({ name: 'vehicle_no' })
  vehicleNo: string;

  @Column({ name: 'driver_name' })
  driverName: string;

  @Column({ name: 'driver_phone', type: 'varchar', nullable: true })
  driverPhone: string;

  @Column({
    type: 'enum',
    enum: DispatchStatus,
    default: DispatchStatus.LOADING,
  })
  status: DispatchStatus;

  @Column({ name: 'loading_photos', type: 'jsonb', nullable: true })
  loadingPhotos: string[];

  @Column({ name: 'dispatch_at', type: 'timestamp', nullable: true })
  dispatchedAt: Date;

  @Column({ name: 'delivered_at', type: 'timestamp', nullable: true })
  deliveredAt: Date;

  /** Fields without a column of their own, see ExtraFields. */
  @Column({ type: 'jsonb', nullable: true })
  details: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
