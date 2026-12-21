import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

const money = {
  to: (v?: number | null) => v,
  from: (v?: string | null) => (v === null || v === undefined ? null : Number(v)),
};

/**
 * A maintenance job on a support hardware asset: scheduled, started,
 * completed (with actual cost) or cancelled. Completing a recurring job
 * schedules the next one and updates the asset's service history.
 */
@Entity('support_hw_maintenance_jobs')
@Index('IDX_support_hw_maintenance_jobs_company_asset', ['companyId', 'assetId'])
export class SupportAssetMaintenance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  companyId: string;

  @Column()
  maintenanceNumber: string;

  @Column({ type: 'uuid' })
  assetId: string;

  @Column({ type: 'varchar', nullable: true })
  assetTag: string | null;

  @Column({ type: 'varchar', nullable: true })
  assetName: string | null;

  @Column({ type: 'varchar', nullable: true })
  assetCategory: string | null;

  /** Preventive, Corrective, Predictive, Emergency. */
  @Column({ type: 'varchar', default: 'Preventive' })
  maintenanceType: string;

  /** Critical, High, Medium, Low. */
  @Column({ type: 'varchar', default: 'Medium' })
  priority: string;

  /** Scheduled, In Progress, Completed, Cancelled (Overdue is derived from dueDate). */
  @Column({ type: 'varchar', default: 'Scheduled' })
  status: string;

  /** Weekly, Monthly, Quarterly, Semi-Annual, Annual, One-time. */
  @Column({ type: 'varchar', default: 'One-time' })
  frequency: string;

  @Column({ type: 'date' })
  dueDate: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', nullable: true })
  estimatedDuration: string | null;

  @Column({ type: 'numeric', precision: 12, scale: 2, default: 0, transformer: money })
  estimatedCost: number;

  @Column({ type: 'numeric', precision: 12, scale: 2, nullable: true, transformer: money })
  actualCost: number | null;

  @Column({ type: 'varchar', nullable: true })
  technician: string | null;

  @Column({ type: 'varchar', nullable: true })
  team: string | null;

  @Column({ type: 'varchar', nullable: true })
  contactEmail: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  /** The asset's status before work started, restored on completion. */
  @Column({ type: 'varchar', nullable: true })
  assetPreviousStatus: string | null;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date | null;

  @Column({ type: 'int', nullable: true })
  downtimeMinutes: number | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
