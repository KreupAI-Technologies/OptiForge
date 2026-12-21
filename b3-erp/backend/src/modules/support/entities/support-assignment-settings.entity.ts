import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** Company-wide auto-assignment behaviour for new support tickets. */
@Entity('support_assignment_settings')
@Index('UQ_support_assignment_settings_company', ['companyId'], { unique: true })
export class SupportAssignmentSettings {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  companyId: string;

  /** Run the assignment rules on every new unassigned ticket. */
  @Column({ default: true })
  autoAssignEnabled: boolean;

  /** E-mail the agent a ticket was auto-assigned to. */
  @Column({ default: true })
  notifyAgentOnAssign: boolean;

  /** An agent with this many open tickets is skipped. */
  @Column({ type: 'int', default: 15 })
  maxTicketsPerAgent: number;

  /** Load balancing prefers agents below this share (%) of their capacity. */
  @Column({ type: 'int', default: 80 })
  loadBalancingThreshold: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
