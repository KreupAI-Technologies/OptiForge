import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Packing floor records (materials, jobs, staging, shipping bills). These
 * tables used to exist only in prisma/manual/orphan_packaging.sql and were
 * read with raw SQL, so they had no company column and every company saw
 * every row. companyId is filled from the signed-in user's company by the
 * tenant subscriber, and reads are filtered by it.
 */
abstract class PackagingRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @Index()
  @Column({ type: 'varchar', length: 100, nullable: true })
  projectId: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('packaging_materials')
export class PackagingMaterial extends PackagingRecord {
  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 50, default: 'Protection' })
  category: string;

  @Column({ type: 'numeric', precision: 12, scale: 2, default: 0 })
  currentStock: string;

  @Column({ type: 'numeric', precision: 12, scale: 2, default: 0 })
  required: string;

  @Column({ type: 'varchar', length: 30, default: 'pcs' })
  unit: string;

  @Column({ type: 'varchar', length: 30, default: 'Available' })
  status: string;
}

@Entity('packaging_jobs')
export class PackagingJob extends PackagingRecord {
  @Column({ type: 'varchar', length: 100, nullable: true })
  woNumber: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  productName: string | null;

  @Column({ type: 'int', default: 0 })
  quantity: number;

  @Column({ type: 'varchar', length: 30, default: 'In Queue' })
  status: string;

  @Column({ type: 'varchar', length: 150, nullable: true })
  packingTeam: string | null;

  @Column({ type: 'date', nullable: true })
  startDate: string | null;

  @Column({ type: 'date', nullable: true })
  completionDate: string | null;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  materialsUsed: Record<string, unknown>;
}

@Entity('packaging_staging')
export class PackagingStaging extends PackagingRecord {
  @Column({ type: 'varchar', length: 100, nullable: true })
  woNumber: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  productName: string | null;

  @Column({ type: 'int', default: 0 })
  quantity: number;

  @Column({ type: 'boolean', default: false })
  packingComplete: boolean;

  @Column({ type: 'varchar', length: 100, nullable: true })
  shippingBillNumber: string | null;

  @Column({ type: 'varchar', length: 30, default: 'Staging' })
  status: string;

  @Column({ type: 'date', nullable: true })
  stagedDate: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  customerName: string | null;

  @Column({ type: 'text', nullable: true })
  deliveryAddress: string | null;

  @Column({ type: 'varchar', length: 50, default: 'Own Vehicle' })
  transportMethod: string;
}

@Entity('packaging_shipping_bills')
export class PackagingShippingBill extends PackagingRecord {
  @Column({ type: 'varchar', length: 100 })
  billNumber: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  orderNumber: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  customerName: string | null;

  @Column({ type: 'varchar', length: 250, nullable: true })
  destination: string | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  items: unknown[];

  @Column({ type: 'int', default: 0 })
  totalPackages: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  totalWeight: string | null;

  @Column({ type: 'varchar', length: 30, default: 'Draft' })
  status: string;
}
