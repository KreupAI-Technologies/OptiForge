import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

/**
 * What one user marked on one inbox item: read, flagged, put off until later.
 * It says nothing about the approval itself, so other approvers never see it.
 */
@Entity('workflow_inbox_marks')
@Unique('UQ_workflow_inbox_marks_user_item', ['userId', 'itemKey'])
export class InboxMark {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index('IDX_workflow_inbox_marks_company')
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 36 })
  userId: string;

  /** The approval's id, or `queue-<id>` for an item of the company queue. */
  @Column({ type: 'varchar', length: 60 })
  itemKey: string;

  @Column({ type: 'timestamptz', nullable: true })
  readAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  flaggedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  snoozedUntil: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
