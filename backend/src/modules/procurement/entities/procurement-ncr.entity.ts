import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

// Net-new additive table backing Non-Conformance Reports (NCR) raised from the
// Quality Assurance module. No existing procurement NCR entity exists; the
// project-management module's quality "defects" table is a different context.
export interface NcrHistoryEntry {
  from: string | null;
  to: string;
  at: string;
  by: string | null;
  notes?: string | null;
}

@Entity('procurement_ncrs')
@Index(['companyId', 'status'])
@Index(['companyId', 'createdAt'])
export class ProcurementNcr {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100 })
  companyId: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  ncrNumber: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  inspectionId: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  supplierId: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  supplier: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  // minor | major | critical
  @Column({ type: 'varchar', length: 20, default: 'minor' })
  severity: string;

  // open -> investigating -> capa -> verification -> closed (or cancelled);
  // see NCR_TRANSITIONS in procurement-quality.service.ts.
  @Column({ type: 'varchar', length: 20, default: 'open' })
  status: string;

  @Column({ type: 'text', nullable: true })
  rootCause: string;

  @Column({ type: 'text', nullable: true })
  correctiveAction: string;

  @Column({ type: 'text', nullable: true })
  containmentAction: string | null;

  // use_as_is | rework | return_to_supplier | scrap
  @Column({ type: 'varchar', length: 30, nullable: true })
  disposition: string | null;

  @Column({ type: 'int', nullable: true })
  quantityAffected: number | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  assignedTo: string | null;

  @Column({ type: 'date', nullable: true })
  dueDate: string | null;

  @Column({ type: 'text', nullable: true })
  verificationNotes: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  raisedBy: string | null;

  @Column({ type: 'timestamp', nullable: true })
  closedAt: Date | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  closedBy: string | null;

  // Every status change: { from, to, at, by, notes }.
  @Column({ type: 'jsonb', default: () => "'[]'" })
  history: NcrHistoryEntry[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
