import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('it_security_alerts')
@Index(['companyId'])
@Index('IDX_it_security_alerts_open_subject', ['companyId', 'type', 'subject', 'status'])
export class SecurityAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ nullable: true })
  companyId: string;

  @Column({ length: 100, default: 'suspicious_activity' })
  type: string;

  @Column({ length: 50, default: 'medium' })
  severity: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 50, nullable: true })
  timestamp: string;

  @Column({ length: 150, nullable: true })
  source: string;

  @Column({ length: 100, nullable: true })
  ipAddress: string;

  @Column({ length: 100, nullable: true })
  userId: string;

  @Column({ length: 150, nullable: true })
  userName: string;

  @Column({ length: 50, default: 'new' })
  status: string;

  @Column({ type: 'text', nullable: true })
  actionTaken: string;

  @Column({ length: 150, nullable: true })
  assignedTo: string;

  /** What the alert is about (user:<id> or ip:<address>); repeats fold into an open alert. */
  @Column({ type: 'varchar', length: 200, nullable: true })
  subject: string | null;

  @Column({ type: 'int', default: 1 })
  occurrences: number;

  @Column({ type: 'timestamptz', nullable: true })
  lastSeenAt: Date | null;

  @Column({ type: 'jsonb', nullable: true })
  details: Record<string, unknown> | null;

  @Column({ type: 'varchar', nullable: true })
  resolvedBy: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  resolvedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
