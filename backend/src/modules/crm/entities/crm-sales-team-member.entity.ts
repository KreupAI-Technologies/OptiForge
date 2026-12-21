import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** A salesperson on a CRM sales team (Settings → Teams). Performance is computed from leads and activities. */
@Entity('crm_sales_team_members')
export class CrmSalesTeamMember {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_crm_sales_team_members' })
  id: string;

  @Index('IDX_crm_sales_team_members_companyId')
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @Index('IDX_crm_sales_team_members_teamId')
  @Column({ type: 'uuid', nullable: true })
  teamId: string | null;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  email: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  phone: string | null;

  /** sales_rep | sales_manager | team_lead | director | vp_sales | account_executive | sdr */
  @Column({ type: 'varchar', length: 40, default: 'sales_rep' })
  role: string;

  /** active | inactive | on_leave */
  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  location: string | null;

  @Column({ type: 'varchar', length: 60, nullable: true })
  timezone: string | null;

  @Column({ type: 'date', nullable: true })
  hireDate: string | null;

  /** Revenue quota for the period. */
  @Column({ type: 'numeric', precision: 15, scale: 2, default: 0 })
  quota: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  manager: string | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  specializations: string[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  certifications: string[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
