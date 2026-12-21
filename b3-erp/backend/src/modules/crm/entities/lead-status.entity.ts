import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Unique,
} from 'typeorm';

export enum LeadStatusState {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
}

@Unique('UQ_crm_lead_statuses_company_code', ['companyId', 'code'])
@Entity('crm_lead_statuses')
export class LeadStatusEntity {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Column({ type: 'text', nullable: true })
  companyId: string | null;

  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({})
  code: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', nullable: true })
  color: string;

  @Column({ type: 'int', default: 0 })
  sequenceOrder: number;

  @Column({ default: false })
  isFinal: boolean;

  @Column({ default: false })
  isWon: boolean;

  @Column({ default: false })
  isLost: boolean;

  @Column({
    type: 'enum',
    enum: LeadStatusState,
    default: LeadStatusState.ACTIVE,
  })
  status: LeadStatusState;

  @Column({ default: true })
  isSystem: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
