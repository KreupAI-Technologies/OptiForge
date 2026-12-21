import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * A timestamped note on an ITIL record (change, problem or incident): the
 * discussion and the lifecycle trail (approvals, holds, RCA, reviews).
 */
@Entity('support_itil_notes')
@Index('IDX_support_itil_notes_company_record', ['companyId', 'recordType', 'recordId'])
export class SupportItilNote {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  companyId: string;

  /** change | problem | incident */
  @Column({ type: 'varchar', length: 20 })
  recordType: string;

  @Column({ type: 'uuid' })
  recordId: string;

  /** comment, or the lifecycle step that wrote it (approved, rejected, on_hold, rca_started, ...). */
  @Column({ type: 'varchar', length: 40, default: 'comment' })
  kind: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'varchar', nullable: true })
  author: string | null;

  @CreateDateColumn()
  createdAt: Date;
}
