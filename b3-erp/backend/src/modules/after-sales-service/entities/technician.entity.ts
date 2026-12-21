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

export const TECH_AVAILABILITY = [
  'available',
  'en_route',
  'on_job',
  'off_duty',
  'on_leave',
] as const;
export type TechAvailability = (typeof TECH_AVAILABILITY)[number];

/** Field service technician (technicians): skills, service areas and where they start the day. */
@Index('technicians_technicianCode_companyId_key', ['technicianCode', 'companyId'], {
  unique: true,
})
@Entity('technicians')
export class Technician {
  @PrimaryColumn({ type: 'text' })
  id: string;

  @BeforeInsert()
  assignId() {
    if (!this.id) this.id = randomUUID();
  }

  @Column({ type: 'text' })
  companyId: string;

  @Column({ type: 'text' })
  technicianCode: string;

  @Column({ type: 'text' })
  technicianName: string;

  @Column({ type: 'text', nullable: true })
  employeeId: string | null;

  @Column({ type: 'text', nullable: true })
  email: string | null;

  @Column({ type: 'text' })
  phone: string;

  @Column({ type: 'text', nullable: true })
  alternatePhone: string | null;

  @Column({ type: 'text', array: true, nullable: true })
  skills: string[] | null;

  @Column({ type: 'text', array: true, nullable: true })
  certifications: string[] | null;

  @Column({ type: 'text', array: true, nullable: true })
  productExpertise: string[] | null;

  @Column({ type: 'int', nullable: true })
  experienceYears: number | null;

  /** Base location; "lat,lng" when known, used as the start of the day's route. */
  @Column({ type: 'text', nullable: true })
  baseLocation: string | null;

  @Column({ type: 'text', array: true, nullable: true })
  serviceAreas: string[] | null;

  /** Last known position, "lat,lng". */
  @Column({ type: 'text', nullable: true })
  currentLocation: string | null;

  @Column({ type: 'text', nullable: true })
  gpsDeviceId: string | null;

  @Column({ type: 'boolean', default: true })
  isAvailable: boolean;

  @Column({ type: 'text', default: 'available' })
  availabilityStatus: TechAvailability;

  @Column({ type: 'jsonb', nullable: true })
  workingHours: Record<string, unknown> | null;

  @Column({ type: 'int', default: 0 })
  totalJobsCompleted: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, nullable: true })
  averageRating: string | null;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  firstTimeFixRate: string | null;

  @Column({ type: 'int', nullable: true })
  avgResponseTime: number | null;

  @Column({ type: 'text', nullable: true })
  vehicleAssigned: string | null;

  @Column({ type: 'text', nullable: true })
  vehicleNumber: string | null;

  @Column({ type: 'jsonb', nullable: true })
  toolsAssigned: unknown | null;

  @Column({ type: 'jsonb', nullable: true })
  partsInventory: unknown | null;

  @Column({ type: 'text', default: 'active' })
  status: string;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  joiningDate: Date | null;

  @Column({ type: 'text', nullable: true })
  remarks: string | null;

  /** Jobs a technician can take in one day before the dispatcher is stopped. */
  @Column({ type: 'int', default: 4 })
  maxJobsPerDay: number;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ type: 'timestamp', precision: 3 })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamp', precision: 3 })
  updatedAt: Date;
}
