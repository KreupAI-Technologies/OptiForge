import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  Index,
  Unique,
} from 'typeorm';
import { Project } from './project.entity';

export enum ApprovalStatus {
  SENT = 'SENT',
  VIEWED = 'VIEWED',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

@Unique('UQ_external_approvals_company_magicToken', ['companyId', 'magicToken'])
@Entity('external_approvals')
export class ExternalApproval {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  projectId: string;

  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  project: Project;

  @Column()
  attachmentId: string; // The drawing or document being approved

  @Column()
  clientEmail: string;

  @Column({})
  magicToken: string;

  @Column({
    type: 'enum',
    enum: ApprovalStatus,
    default: ApprovalStatus.SENT,
  })
  status: ApprovalStatus;

  @Column({ type: 'varchar', nullable: true })
  signatureUrl?: string;

  @Column('text', { nullable: true })
  comments?: string;

  @Column({ type: 'timestamp', nullable: true })
  expiresAt: Date;

  /** Who sent the request; told in the app when the client answers. */
  @Column({ type: 'varchar', nullable: true })
  requestedById?: string | null;

  /** Name and position the client signed with. */
  @Column({ type: 'varchar', nullable: true })
  answeredBy?: string | null;

  @Column({ type: 'timestamp', nullable: true })
  answeredAt?: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
