import { randomUUID } from 'crypto';
import {
  BeforeInsert,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ServiceRequestRecord } from './service-request-record.entity';

/**
 * Field service job (field_service_jobs): a technician visit, usually for a
 * service request.
 *
 *   scheduled -> assigned -> dispatched -> in_progress -> completed
 *   scheduled / assigned / dispatched -> cancelled
 *   assigned / dispatched -> scheduled (unassign or reschedule)
 */
export const FSJ_STATUSES = [
  'scheduled',
  'assigned',
  'dispatched',
  'in_progress',
  'completed',
  'cancelled',
] as const;
export type FsjStatus = (typeof FSJ_STATUSES)[number];
export const FSJ_TYPES = [
  'repair',
  'installation',
  'maintenance',
  'inspection',
  'emergency',
  'follow_up',
] as const;
export const FSJ_PRIORITIES = ['critical', 'high', 'medium', 'low'] as const;
export const FSJ_TIME_SLOTS = [
  '08:00-10:00',
  '10:00-12:00',
  '12:00-14:00',
  '14:00-16:00',
  '16:00-18:00',
] as const;

export interface FsjPart {
  partNumber?: string;
  description: string;
  quantity: number;
  unitPrice: number;
}
export interface FsjEvent {
  at: string;
  by: string;
  action: string;
  from?: string | null;
  to?: string | null;
  note?: string | null;
}

@Index('field_service_jobs_jobCode_companyId_key', ['jobCode', 'companyId'], { unique: true })
@Index('field_service_jobs_jobNumber_companyId_key', ['jobNumber', 'companyId'], { unique: true })
@Index('IDX_field_service_jobs_company_date', ['companyId', 'scheduledDate'])
@Index('IDX_field_service_jobs_technician', ['technicianId'])
@Entity('field_service_jobs')
export class FieldServiceJobRecord {
  @PrimaryColumn({ type: 'text' })
  id: string;

  @BeforeInsert()
  assignId() {
    if (!this.id) this.id = randomUUID();
  }

  @Column({ type: 'text' })
  companyId: string;

  @Column({ type: 'text' })
  jobCode: string;

  @Column({ type: 'text' })
  jobNumber: string;

  @Column({ type: 'text' })
  jobType: string;

  @Column({ type: 'text', nullable: true })
  serviceRequestId: string | null;

  @ManyToOne(() => ServiceRequestRecord, { onDelete: 'SET NULL', onUpdate: 'CASCADE' })
  @JoinColumn({
    name: 'serviceRequestId',
    foreignKeyConstraintName: 'field_service_jobs_serviceRequestId_fkey',
  })
  serviceRequest?: ServiceRequestRecord;

  @Column({ type: 'text', nullable: true })
  contractId: string | null;

  @Column({ type: 'text', nullable: true })
  installationId: string | null;

  @Column({ type: 'text', nullable: true })
  customerId: string | null;

  @Column({ type: 'text' })
  customerName: string;

  @Column({ type: 'text', nullable: true })
  customerContact: string | null;

  @Column({ type: 'text', nullable: true })
  customerPhone: string | null;

  @Column({ type: 'text' })
  serviceAddress: string;

  @Column({ type: 'text', nullable: true })
  city: string | null;

  @Column({ type: 'text', nullable: true })
  state: string | null;

  @Column({ type: 'text', nullable: true })
  pincode: string | null;

  /** "lat,lng" of the site, used for routing. */
  @Column({ type: 'text', nullable: true })
  gpsCoordinates: string | null;

  @Column({ type: 'text', nullable: true })
  siteContactPerson: string | null;

  @Column({ type: 'text', nullable: true })
  siteContactPhone: string | null;

  @Column({ type: 'text', nullable: true })
  equipmentId: string | null;

  @Column({ type: 'text', nullable: true })
  serialNumber: string | null;

  @Column({ type: 'text', nullable: true })
  productName: string | null;

  @Column({ type: 'text', nullable: true })
  technicianId: string | null;

  @Column({ type: 'text', nullable: true })
  technicianName: string | null;

  @Column({ type: 'text', nullable: true })
  technicianContact: string | null;

  @Column({ type: 'text', nullable: true })
  teamId: string | null;

  @Column({ type: 'timestamp', precision: 3 })
  scheduledDate: Date;

  @Column({ type: 'text', nullable: true })
  scheduledTimeSlot: string | null;

  /** Minutes. */
  @Column({ type: 'int', nullable: true })
  estimatedDuration: number | null;

  @Column({ type: 'text', default: 'medium' })
  priority: string;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  assignedAt: Date | null;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  dispatchedAt: Date | null;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  actualStartTime: Date | null;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  actualEndTime: Date | null;

  /** Minutes of travel to the site. */
  @Column({ type: 'int', nullable: true })
  travelTime: number | null;

  /** Kilometres from the previous stop, as planned by the route. */
  @Column({ type: 'decimal', precision: 8, scale: 2, nullable: true })
  travelDistance: string | null;

  /** Position of the stop in the technician's route for the day. */
  @Column({ type: 'int', nullable: true })
  routeSequence: number | null;

  @Column({ type: 'text', nullable: true })
  workDescription: string | null;

  @Column({ type: 'text', nullable: true })
  workPerformed: string | null;

  @Column({ type: 'jsonb', nullable: true })
  partsUsed: FsjPart[] | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  partsCost: string | null;

  @Column({ type: 'decimal', precision: 6, scale: 2, nullable: true })
  laborHours: string | null;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  laborCost: string | null;

  @Column({ type: 'decimal', precision: 8, scale: 2, nullable: true })
  travelCost: string | null;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  otherCharges: string | null;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  totalCost: string | null;

  /** Name of the person who signed off on site. */
  @Column({ type: 'text', nullable: true })
  customerSignature: string | null;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  signoffDate: Date | null;

  @Column({ type: 'text', nullable: true })
  jobReport: string | null;

  @Column({ type: 'jsonb', nullable: true })
  photos: string[] | null;

  @Column({ type: 'text', default: 'scheduled' })
  status: FsjStatus;

  @Column({ type: 'text', nullable: true })
  completionNotes: string | null;

  @Column({ type: 'boolean', nullable: true })
  firstTimeFix: boolean | null;

  @Column({ type: 'boolean', default: false })
  followUpRequired: boolean;

  @Column({ type: 'text', nullable: true })
  cancellationReason: string | null;

  @Column({ type: 'boolean', default: true })
  isBillable: boolean;

  @Column({ type: 'text', nullable: true })
  billingStatus: string | null;

  @Column({ type: 'text', nullable: true })
  invoiceId: string | null;

  @Column({ type: 'int', nullable: true })
  customerRating: number | null;

  @Column({ type: 'text', nullable: true })
  customerFeedback: string | null;

  @Column({ type: 'text', nullable: true })
  remarks: string | null;

  /** Every step of the job: who did what, when. */
  @Column({ type: 'jsonb', default: () => "'[]'" })
  timeline: FsjEvent[];

  @Column({ type: 'text', nullable: true })
  createdBy: string | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ type: 'timestamp', precision: 3 })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamp', precision: 3 })
  updatedAt: Date;
}
