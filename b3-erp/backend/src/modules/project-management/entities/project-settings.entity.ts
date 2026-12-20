import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Per-company project settings. Only settings that something reads live here:
 * the prefix of new project numbers (PREFIX-YYYY-NNNN).
 */
@Entity('pm_project_settings')
export class ProjectSettingsEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'varchar', unique: true, default: 'default' })
  companyId: string;

  @Column({ name: 'default_project_prefix', type: 'varchar', default: 'PRJ' })
  defaultProjectPrefix: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
