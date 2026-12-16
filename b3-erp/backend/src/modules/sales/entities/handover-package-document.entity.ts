import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  UpdateDateColumn,
} from 'typeorm';

@Entity('sales_handover_package_documents')
export class HandoverPackageDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: true })
  companyId: string;

  /** The handover this document belongs to. */
  @Index('IDX_sales_handover_docs_handoverId')
  @Column({ type: 'varchar', nullable: true })
  handoverId: string;

  // Project number the package is for (kept for older packages).
  @Column({ type: 'varchar', nullable: true })
  projectId: string;

  @Column({ type: 'varchar', nullable: true })
  projectNumber: string;

  @Column({ type: 'varchar', nullable: true })
  projectName: string;

  @Column({ type: 'varchar', nullable: true })
  customer: string;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'varchar', nullable: true })
  type: string;

  /** Missing or Uploaded. */
  @Column({ type: 'varchar', default: 'Missing' })
  status: string;

  /** A required document must be uploaded before the handover can be submitted. */
  @Column({ type: 'boolean', default: true })
  required: boolean;

  /** The uploaded file (attachments module), when there is one. */
  @Column({ type: 'varchar', nullable: true })
  attachmentId: string;

  @Column({ type: 'varchar', nullable: true })
  fileName: string;

  @Column({ type: 'date', nullable: true })
  uploadDate: Date;

  @Column({ type: 'varchar', nullable: true })
  uploadedBy: string;

  @Column({ type: 'text', nullable: true })
  content: string;

  @Column({ type: 'int', default: 0 })
  sortOrder: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
