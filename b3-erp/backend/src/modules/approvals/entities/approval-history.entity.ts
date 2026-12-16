import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, CreateDateColumn, Index } from 'typeorm';
import { ApprovalRequest } from './approval-request.entity';

export enum ApprovalAction {
    APPROVED = 'approved',
    REJECTED = 'rejected',
    PENDING = 'pending',
}

@Entity('approval_history')
export class ApprovalHistory {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'request_id' })
    requestId: string;

    @ManyToOne(() => ApprovalRequest, (request) => request.history, {
        onDelete: 'CASCADE',
    })
    @JoinColumn({ name: 'request_id' })
    request: ApprovalRequest;

    @Column({ type: 'int' })
    level: number;

    @Column({ name: 'approver_id' })
    approverId: string;

    @Column({ type: 'enum', enum: ApprovalAction })
    action: ApprovalAction;

    @Column({ type: 'text', nullable: true })
    comment: string;

    @CreateDateColumn({ name: 'timestamp' })
    timestamp: Date;
}
