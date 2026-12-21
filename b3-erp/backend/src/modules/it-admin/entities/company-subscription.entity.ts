import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * What a company has bought: plan name, named-user seats, modules and how
 * long. Set by system administrators. A company without a row (or a null
 * field) is unrestricted, so on-prem installs need nothing.
 */
@Entity('it_company_subscriptions')
@Index('UQ_it_company_subscriptions_company', ['companyId'], { unique: true })
export class CompanySubscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  companyId: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  plan: string | null;

  /** Named users that may be active at once; null = unlimited. */
  @Column({ type: 'int', nullable: true })
  seatLimit: number | null;

  /** Licensed modules (PermissionModule codes); null = all. */
  @Column({ type: 'text', array: true, nullable: true })
  modules: string[] | null;

  @Column({ type: 'date', nullable: true })
  validUntil: string | null;

  /** Days after validUntil before the company becomes read-only. */
  @Column({ type: 'int', default: 14 })
  graceDays: number;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'varchar', nullable: true })
  updatedBy: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
