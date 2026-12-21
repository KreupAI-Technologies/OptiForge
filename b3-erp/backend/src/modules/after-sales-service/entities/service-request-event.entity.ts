import { randomUUID } from 'crypto';
import { BeforeInsert, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { ServiceRequestRecord } from './service-request-record.entity';

/** One step in a service request's history (service_request_history). */
@Entity('service_request_history')
export class ServiceRequestEvent {
  @PrimaryColumn({ type: 'text' })
  id: string;

  @BeforeInsert()
  assignId() {
    if (!this.id) this.id = randomUUID();
  }

  @Column({ type: 'text' })
  companyId: string;

  @Index('IDX_service_request_history_request')
  @Column({ type: 'text' })
  serviceRequestId: string;

  @ManyToOne(() => ServiceRequestRecord, { onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({
    name: 'serviceRequestId',
    foreignKeyConstraintName: 'service_request_history_serviceRequestId_fkey',
  })
  serviceRequest?: ServiceRequestRecord;

  /** created, acknowledged, assigned, started, on_hold, resumed, resolved, closed, reopened, escalated, cancelled, note_added, updated */
  @Column({ type: 'text' })
  action: string;

  @Column({ type: 'text', nullable: true })
  previousStatus: string | null;

  @Column({ type: 'text', nullable: true })
  newStatus: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'text', nullable: true })
  performedBy: string | null;

  @Column({ type: 'timestamp', precision: 3, default: () => 'CURRENT_TIMESTAMP' })
  performedAt: Date;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'timestamp', precision: 3, default: () => 'CURRENT_TIMESTAMP' })
  createdAt: Date;
}
