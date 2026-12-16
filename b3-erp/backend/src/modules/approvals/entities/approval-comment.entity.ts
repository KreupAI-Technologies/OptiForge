import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, CreateDateColumn, Index } from 'typeorm';
import { ApprovalRequest } from './approval-request.entity';

@Entity('approval_comments')
export class ApprovalComment {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'request_id' })
    requestId: string;

    @ManyToOne(() => ApprovalRequest, (request) => request.comments, {
        onDelete: 'CASCADE',
    })
    @JoinColumn({ name: 'request_id' })
    request: ApprovalRequest;

    @Column({ name: 'user_id' })
    userId: string;

    @Column({ type: 'text' })
    comment: string;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;
}
