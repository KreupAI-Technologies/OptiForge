import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, Index } from 'typeorm';

/**
 * A free-text comment attached to a workflow approval.
 * Backs the approvals document-view "comments" panel.
 */
@Entity('workflow_approval_comments')
export class ApprovalComment {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column()
    // Same name as prisma/manual/orphan_workflow_comments.sql created it.
    @Index('IDX_workflow_approval_comments_approval')
    approvalId: string;

    @Column({ type: 'varchar', nullable: true })
    authorId: string;

    @Column({ type: 'varchar', nullable: true })
    authorName: string;

    @Column({ type: 'text' })
    body: string;

    @Column({ type: 'jsonb', nullable: true })
    metadata: Record<string, any>;

    @CreateDateColumn()
    createdAt: Date;
}
