import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export interface AssetPlace {
  location?: string;
  building?: string;
  floor?: string;
  room?: string;
  person?: string;
  department?: string;
  email?: string;
}

/**
 * A move of a support hardware asset (transfer, assignment, return, storage,
 * repair, disposal). Completing it writes the destination onto the asset.
 */
@Entity('support_hw_movements')
@Index('IDX_support_hw_movements_company_asset', ['companyId', 'assetId'])
export class SupportAssetMovement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  companyId: string;

  @Column()
  movementNumber: string;

  @Column({ type: 'uuid' })
  assetId: string;

  @Column({ type: 'varchar', nullable: true })
  assetTag: string | null;

  @Column({ type: 'varchar', nullable: true })
  assetName: string | null;

  /** Transfer, Assignment, Return, Maintenance, Storage, Disposal. */
  @Column({ type: 'varchar', default: 'Transfer' })
  movementType: string;

  /** Pending, In Transit, Completed, Cancelled. */
  @Column({ type: 'varchar', default: 'Pending' })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  fromPlace: AssetPlace | null;

  @Column({ type: 'jsonb', nullable: true })
  toPlace: AssetPlace | null;

  @Column({ type: 'varchar', nullable: true })
  requestedBy: string | null;

  @Column({ type: 'varchar', nullable: true })
  requestedByDepartment: string | null;

  @Column({ type: 'date', nullable: true })
  scheduledDate: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  cancelledAt: Date | null;

  @Column({ type: 'text', nullable: true })
  cancelReason: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
