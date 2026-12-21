import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Index('IDX_pm_resource_allocations_company_resource', ['companyId', 'resourceName'])
@Entity('pm_resource_allocations')
export class PmResourceAllocationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'varchar', default: 'default' })
  companyId: string;

  @Column({ name: 'resource_id', type: 'varchar', nullable: true })
  resourceId: string;

  @Column({ name: 'resource_name', type: 'varchar', nullable: true })
  resourceName: string;

  @Column({ type: 'varchar', nullable: true })
  role: string;

  @Column({ name: 'project_phase', type: 'varchar', nullable: true })
  projectPhase: string;

  @Column({ name: 'allocated_hours', type: 'numeric', precision: 10, scale: 2, default: 0 })
  allocatedHours: number;

  @Column({ name: 'start_date', type: 'varchar', nullable: true })
  startDate: string;

  @Column({ name: 'end_date', type: 'varchar', nullable: true })
  endDate: string;

  @Column({ type: 'int', default: 0 })
  allocation: number;

  @Column({ name: 'project_id', type: 'varchar', nullable: true })
  projectId: string;

  @Column({ name: 'project_name', type: 'varchar', nullable: true })
  projectName: string;

  /** active | completed | cancelled */
  @Column({ type: 'varchar', default: 'active' })
  status: string;

  /** The resource request this allocation fulfils, when it came from one. */
  @Column({ name: 'request_id', type: 'varchar', nullable: true })
  requestId: string;

  /** Cost rate per hour for this booking. */
  @Column({ name: 'hourly_rate', type: 'numeric', precision: 10, scale: 2, default: 0 })
  hourlyRate: number;

  /** Ids of allocations whose overlap with this one was reviewed and accepted. */
  @Column({ name: 'acknowledged_overlaps', type: 'simple-array', nullable: true })
  acknowledgedOverlaps: string[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
