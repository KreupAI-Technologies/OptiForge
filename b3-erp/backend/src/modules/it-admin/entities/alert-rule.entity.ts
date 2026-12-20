import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * A company's settings for one built-in security alert rule
 * (services/security-detectors.ts). Rows only exist once a company changes
 * a rule; null columns mean "the rule's default".
 */
@Entity('it_alert_rules')
@Index('UQ_it_alert_rules_company_detector', ['companyId', 'detector'], { unique: true })
export class AlertRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  companyId: string;

  @Column({ type: 'varchar', length: 60 })
  detector: string;

  @Column({ type: 'boolean', nullable: true })
  enabled: boolean | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  severity: string | null;

  @Column({ type: 'int', nullable: true })
  threshold: number | null;

  @Column({ type: 'int', nullable: true })
  windowMinutes: number | null;

  @Column({ type: 'boolean', nullable: true })
  notifyAdmins: boolean | null;

  @Column({ type: 'boolean', nullable: true })
  notifyInApp: boolean | null;

  @Column({ type: 'text', array: true, nullable: true })
  notifyEmails: string[] | null;

  @Column({ type: 'varchar', nullable: true })
  updatedBy: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
