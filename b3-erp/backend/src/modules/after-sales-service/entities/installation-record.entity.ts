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
import { AfterSalesEvent } from './warranty-record.entity';

/**
 * Equipment installation at a customer site (installations).
 *
 *   pending -> scheduled -> in_progress -> completed -> handed_over
 *   pending / scheduled -> cancelled
 *
 * Scheduling needs a ready site (survey) unless the planner overrides it with
 * a note; completion needs the functional and safety tests and a serial
 * number on every unit; handover needs the customer's sign-off and can
 * register warranties for the installed units.
 */
export const INSTALLATION_STATUSES = [
  'pending',
  'scheduled',
  'in_progress',
  'completed',
  'handed_over',
  'cancelled',
] as const;
export type InstallationState = (typeof INSTALLATION_STATUSES)[number];

/** Site readiness items checked during the survey. */
export const SITE_CHECKS = [
  'electrical',
  'water',
  'gas',
  'drainage',
  'ventilation',
  'space',
  'access',
] as const;
export type SiteCheck = (typeof SITE_CHECKS)[number];

/** Installation steps; completion percentage is the share done. */
export const INSTALL_STEPS = [
  'unpacking',
  'positioning',
  'levelling',
  'utilities_connected',
  'functional_test',
  'safety_test',
  'customer_training',
] as const;
export type InstallStep = (typeof INSTALL_STEPS)[number];

export interface InstallationItem {
  productName: string;
  productCode?: string | null;
  quantity: number;
  serialNumber?: string | null;
  warrantyMonths?: number | null;
  warrantyId?: string | null;
}

export interface SiteSurvey {
  surveyedAt: string;
  surveyedBy: string;
  checks: Partial<Record<SiteCheck, boolean>>;
  notes?: string | null;
  ready: boolean;
}

@Index('installations_installationCode_companyId_key', ['installationCode', 'companyId'], {
  unique: true,
})
@Index('installations_installationNumber_companyId_key', ['installationNumber', 'companyId'], {
  unique: true,
})
@Index('IDX_installations_company_date', ['companyId', 'scheduledDate'])
@Entity('installations')
export class InstallationRecord {
  @PrimaryColumn({ type: 'text' })
  id: string;

  @BeforeInsert()
  assignId() {
    if (!this.id) this.id = randomUUID();
  }

  @Column({ type: 'text' })
  companyId: string;

  @Column({ type: 'text' })
  installationCode: string;

  @Column({ type: 'text' })
  installationNumber: string;

  @Column({ type: 'text', nullable: true })
  salesOrderId: string | null;

  @Column({ type: 'text', nullable: true })
  salesOrderNumber: string | null;

  @Column({ type: 'text', nullable: true })
  deliveryNoteId: string | null;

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

  @Column({ type: 'text' })
  installationAddress: string;

  @Column({ type: 'text', nullable: true })
  city: string | null;

  @Column({ type: 'text', nullable: true })
  state: string | null;

  @Column({ type: 'text', nullable: true })
  pincode: string | null;

  @Column({ type: 'text', nullable: true })
  siteContactPerson: string | null;

  @Column({ type: 'text', nullable: true })
  siteContactPhone: string | null;

  @Column({ type: 'text', nullable: true })
  siteReadinessNotes: string | null;

  @Column({ type: 'jsonb', nullable: true })
  siteSurvey: SiteSurvey | null;

  @Column({ type: 'jsonb' })
  equipmentItems: InstallationItem[];

  @Column({ type: 'int' })
  totalItems: number;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  requestedDate: Date | null;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  scheduledDate: Date | null;

  @Column({ type: 'text', nullable: true })
  scheduledTimeSlot: string | null;

  /** Minutes. */
  @Column({ type: 'int', nullable: true })
  estimatedDuration: number | null;

  @Column({ type: 'text', nullable: true })
  assignedTeam: string | null;

  @Column({ type: 'text', nullable: true })
  leadTechnicianId: string | null;

  @Column({ type: 'text', nullable: true })
  leadTechnician: string | null;

  @Column({ type: 'text', array: true, nullable: true })
  technicianIds: string[] | null;

  @Column({ type: 'int', default: 0 })
  rescheduleCount: number;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  actualStartDate: Date | null;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  actualEndDate: Date | null;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  siteArrivalTime: Date | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  stepsDone: InstallStep[];

  @Column({ type: 'text', nullable: true })
  installationNotes: string | null;

  @Column({ type: 'text', nullable: true })
  configurationDone: string | null;

  @Column({ type: 'boolean', default: false })
  testingDone: boolean;

  @Column({ type: 'boolean', default: false })
  trainingProvided: boolean;

  /** Name of the customer representative who signed off. */
  @Column({ type: 'text', nullable: true })
  customerSignature: string | null;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  signoffDate: Date | null;

  @Column({ type: 'text', nullable: true })
  installationReport: string | null;

  @Column({ type: 'jsonb', nullable: true })
  photos: unknown;

  @Column({ type: 'text', default: 'pending' })
  status: InstallationState;

  @Column({ type: 'int', default: 0 })
  completionPercentage: number;

  @Column({ type: 'boolean', default: false })
  hasIssues: boolean;

  @Column({ type: 'text', nullable: true })
  issueDescription: string | null;

  @Column({ type: 'int', nullable: true })
  customerRating: number | null;

  @Column({ type: 'text', nullable: true })
  cancellationReason: string | null;

  @Column({ type: 'text', nullable: true })
  remarks: string | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  timeline: AfterSalesEvent[];

  @Column({ type: 'text', nullable: true })
  createdBy: string | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ type: 'timestamp', precision: 3 })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamp', precision: 3 })
  updatedAt: Date;
}
