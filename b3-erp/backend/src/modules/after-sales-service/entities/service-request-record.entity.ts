import { randomUUID } from 'crypto';
import {
  BeforeInsert,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * After-sales service request (service ticket), stored in service_requests.
 *
 *   open -> acknowledged (first response) -> in_progress <-> on_hold
 *   in_progress -> resolved -> closed, or reopened -> in_progress
 *   open / acknowledged / in_progress / on_hold -> cancelled
 *
 * Response and resolution due times come from the company's SLA policy for
 * the priority (sla_configurations), else the defaults in sla.ts.
 */
export const SR_STATUSES = [
  'open',
  'acknowledged',
  'in_progress',
  'on_hold',
  'resolved',
  'closed',
  'cancelled',
] as const;
export type SrStatus = (typeof SR_STATUSES)[number];
export const SR_PRIORITIES = ['critical', 'high', 'medium', 'low'] as const;
export type SrPriority = (typeof SR_PRIORITIES)[number];
export const SR_TYPES = [
  'repair',
  'breakdown',
  'installation',
  'preventive_maintenance',
  'inspection',
  'consultation',
  'training',
  'complaint',
] as const;
export const SR_CHANNELS = [
  'phone',
  'email',
  'web_portal',
  'mobile_app',
  'whatsapp',
  'chat',
  'walk_in',
] as const;

@Index('service_requests_requestCode_companyId_key', ['requestCode', 'companyId'], { unique: true })
@Index('service_requests_requestNumber_companyId_key', ['requestNumber', 'companyId'], {
  unique: true,
})
@Index('IDX_service_requests_company_status', ['companyId', 'status'])
@Index('IDX_service_requests_customer', ['customerId'])
@Entity('service_requests')
export class ServiceRequestRecord {
  @PrimaryColumn({ type: 'text' })
  id: string;

  @BeforeInsert()
  assignId() {
    if (!this.id) this.id = randomUUID();
  }

  @Column({ type: 'text' })
  companyId: string;

  @Column({ type: 'text' })
  requestCode: string;

  @Column({ type: 'text' })
  requestNumber: string;

  @Column({ type: 'timestamp', precision: 3, default: () => 'CURRENT_TIMESTAMP' })
  requestDate: Date;

  /** Service type (repair, installation, ...). */
  @Column({ type: 'text' })
  requestType: string;

  @Column({ type: 'text', nullable: true })
  customerId: string | null;

  @Column({ type: 'text' })
  customerName: string;

  @Column({ type: 'text', nullable: true })
  customerContact: string | null;

  @Column({ type: 'text', nullable: true })
  customerEmail: string | null;

  @Column({ type: 'text', nullable: true })
  customerPhone: string | null;

  @Column({ type: 'text', nullable: true })
  serviceAddress: string | null;

  @Column({ type: 'text', nullable: true })
  serialNumber: string | null;

  @Column({ type: 'text', nullable: true })
  productName: string | null;

  @Column({ type: 'text', nullable: true })
  issueCategory: string | null;

  /** Short subject line. */
  @Column({ type: 'text', nullable: true })
  problemReported: string | null;

  @Column({ type: 'text' })
  issueDescription: string;

  @Column({ type: 'text', default: 'medium' })
  priority: SrPriority;

  @Column({ type: 'text', default: 'open' })
  status: SrStatus;

  /** Channel the request came in through. */
  @Column({ type: 'text', nullable: true })
  source: string | null;

  @Column({ type: 'text', nullable: true })
  slaPolicyId: string | null;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  slaResponseDue: Date | null;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  slaResolutionDue: Date | null;

  @Column({ type: 'boolean', default: false })
  responseBreached: boolean;

  /** Resolution SLA breached. */
  @Column({ type: 'boolean', default: false })
  slaBreached: boolean;

  @Column({ type: 'text', nullable: true })
  assignedTechnicianId: string | null;

  @Column({ type: 'text', nullable: true })
  assignedTechnician: string | null;

  @Column({ type: 'text', nullable: true })
  assignedTeam: string | null;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  assignedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  escalatedTo: string | null;

  @Column({ type: 'int', default: 0 })
  escalationLevel: number;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  escalatedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  escalationReason: string | null;

  @Column({ type: 'text', nullable: true })
  diagnosisNotes: string | null;

  @Column({ type: 'text', nullable: true })
  rootCause: string | null;

  @Column({ type: 'text', nullable: true })
  resolution: string | null;

  @Column({ type: 'text', nullable: true })
  resolutionNotes: string | null;

  @Column({ type: 'jsonb', nullable: true })
  partsUsed: Array<{ partNumber?: string; description: string; quantity: number }> | null;

  @Column({ type: 'decimal', precision: 6, scale: 2, nullable: true })
  laborHours: string | null;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  acknowledgedAt: Date | null;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  scheduledDate: Date | null;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  startedAt: Date | null;

  /** Resolved at. */
  @Column({ type: 'timestamp', precision: 3, nullable: true })
  completedAt: Date | null;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  closedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  closureNotes: string | null;

  @Column({ type: 'text', nullable: true })
  onHoldReason: string | null;

  @Column({ type: 'text', nullable: true })
  cancellationReason: string | null;

  @Column({ type: 'boolean', default: false })
  isBillable: boolean;

  @Column({ type: 'boolean', default: false })
  warrantyApplicable: boolean;

  @Column({ type: 'boolean', default: false })
  contractApplicable: boolean;

  @Column({ type: 'text', nullable: true })
  warrantyId: string | null;

  @Column({ type: 'text', nullable: true })
  contractId: string | null;

  @Column({ type: 'int', nullable: true })
  customerRating: number | null;

  @Column({ type: 'text', nullable: true })
  customerFeedback: string | null;

  @Column({ type: 'text', nullable: true })
  createdBy: string | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ type: 'timestamp', precision: 3 })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamp', precision: 3 })
  updatedAt: Date;
}
