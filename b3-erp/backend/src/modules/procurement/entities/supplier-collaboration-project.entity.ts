import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * A joint improvement project with a supplier (cost reduction, design,
 * sustainability, ...): planning -> in_progress (<-> on_hold) -> completed,
 * or cancelled.
 */
@Entity('procurement_supplier_collab_projects')
@Index('IDX_supplier_collab_projects_company_status', ['companyId', 'status'])
@Index('IDX_supplier_collab_projects_company_number', ['companyId', 'projectNumber'], {
  unique: true,
})
export class SupplierCollaborationProject {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100 })
  companyId: string;

  @Column({ type: 'varchar', length: 50 })
  projectNumber: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'varchar', length: 100 })
  supplierId: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  supplierName: string | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  // planning | in_progress | on_hold | completed | cancelled
  @Column({ type: 'varchar', length: 20, default: 'planning' })
  status: string;

  // high | medium | low
  @Column({ type: 'varchar', length: 10, default: 'medium' })
  priority: string;

  @Column({ type: 'date', nullable: true })
  startDate: string | null;

  @Column({ type: 'date', nullable: true })
  endDate: string | null;

  @Column({ type: 'int', default: 0 })
  progress: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  targetSavings: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  realisedSavings: number | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  team: string[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  history: Array<{
    from: string | null;
    to: string;
    at: string;
    by: string | null;
    notes?: string | null;
  }>;

  @Column({ type: 'varchar', length: 255, nullable: true })
  createdBy: string | null;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
