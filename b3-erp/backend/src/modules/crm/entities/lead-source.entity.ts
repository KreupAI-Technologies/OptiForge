import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum LeadSourceStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
}

@Entity('crm_lead_sources')
export class LeadSource {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Column({ type: 'text', nullable: true })
  companyId: string | null;

  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  code: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', nullable: true })
  icon: string;

  @Column({ type: 'varchar', nullable: true })
  color: string;

  @Column({ type: 'int', default: 0 })
  sortOrder: number;

  @Column({
    type: 'enum',
    enum: LeadSourceStatus,
    default: LeadSourceStatus.ACTIVE,
  })
  status: LeadSourceStatus;

  @Column({ default: true })
  isSystem: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
