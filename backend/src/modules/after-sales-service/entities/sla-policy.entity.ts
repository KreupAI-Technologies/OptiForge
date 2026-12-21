import { randomUUID } from 'crypto';
import {
  BeforeInsert,
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export interface SlaEscalationStep {
  /** Escalation level reached (1, 2, 3 ...). */
  level: number;
  /** Fire when this share of the resolution time has passed (e.g. 0.75, 1). */
  atPercent: number;
  /** Who is told / takes over (team or user name). */
  notifyTo?: string;
}

/** After-sales SLA policy per priority (and optionally service type), in sla_configurations. */
@Index('sla_configurations_slaCode_companyId_key', ['slaCode', 'companyId'], { unique: true })
@Entity('sla_configurations')
export class SlaPolicy {
  @PrimaryColumn({ type: 'text' })
  id: string;

  @BeforeInsert()
  assignId() {
    if (!this.id) this.id = randomUUID();
  }

  @Column({ type: 'text' })
  companyId: string;

  @Column({ type: 'text' })
  slaCode: string;

  @Column({ type: 'text' })
  slaName: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'text', nullable: true })
  priority: string | null;

  @Column({ type: 'text', nullable: true })
  serviceType: string | null;

  @Column({ type: 'int' })
  responseTimeHours: number;

  @Column({ type: 'boolean', default: true })
  responseBusinessHours: boolean;

  @Column({ type: 'int' })
  resolutionTimeHours: number;

  @Column({ type: 'boolean', default: true })
  resolutionBusinessHours: boolean;

  @Column({ type: 'jsonb', nullable: true })
  escalationRules: SlaEscalationStep[] | null;

  @Column({ type: 'boolean', default: false })
  isDefault: boolean;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ type: 'timestamp', precision: 3 })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamp', precision: 3 })
  updatedAt: Date;
}
