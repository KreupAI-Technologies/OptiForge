import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

export enum DisposalMethod {
  SALE = 'sale',
  SCRAP = 'scrap',
  DONATION = 'donation',
  WRITE_OFF = 'write_off',
  TRADE_IN = 'trade_in',
}

export enum DisposalStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

/**
 * Disposal of a fixed asset (GAP-23): requested, approved by someone else,
 * then completed, which takes the asset out of service at its book value on
 * the disposal date and records the gain or loss.
 */
@Unique('UQ_fixed_asset_disposals_company_number', ['companyId', 'disposalNumber'])
@Entity('fixed_asset_disposals')
export class AssetDisposal {
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 50 })
  disposalNumber: string;

  @Index()
  @Column({ type: 'uuid' })
  assetId: string;

  @Column({ length: 50 })
  assetCode: string;

  @Column({ length: 255 })
  assetName: string;

  @Column({ type: 'varchar', length: 20 })
  disposalMethod: DisposalMethod;

  @Column({ type: 'date' })
  disposalDate: string;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  saleProceeds: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  disposalCost: number;

  @Column({ type: 'varchar', length: 255, nullable: true })
  buyer: string | null;

  @Column({ type: 'text' })
  reason: string;

  /** Snapshot when completed. */
  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  originalCost: number | null;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  accumulatedDepreciation: number | null;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  bookValue: number | null;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  gainLoss: number | null;

  @Column({ type: 'varchar', length: 20, default: DisposalStatus.PENDING })
  status: DisposalStatus;

  @Column({ type: 'varchar', length: 100, nullable: true })
  requestedBy: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  approvedBy: string | null;

  @Column({ type: 'timestamp', nullable: true })
  approvedAt: Date | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  completedBy: string | null;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  /** The journal that took the asset off the books. */
  @Column({ type: 'varchar', length: 36, nullable: true })
  journalEntryId: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
