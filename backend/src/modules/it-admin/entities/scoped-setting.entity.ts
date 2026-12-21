import { Column, Entity, PrimaryGeneratedColumn, Unique, UpdateDateColumn } from 'typeorm';

/**
 * A settings value that belongs to one company (userId '') or to one user in
 * a company: branding, session rules, personal preferences. Platform-wide
 * settings stay in it_system_configs, which only system admins change.
 */
@Entity('it_scoped_settings')
@Unique('UQ_it_scoped_settings_scope_key', ['companyId', 'userId', 'key'])
export class ScopedSetting {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  companyId: string;

  /** '' = the whole company; otherwise the user the value belongs to. */
  @Column({ type: 'varchar', length: 64, default: '' })
  userId: string;

  @Column({ type: 'varchar', length: 100 })
  key: string;

  @Column({ type: 'jsonb', nullable: true })
  value: unknown;

  @Column({ type: 'varchar', nullable: true })
  updatedBy: string | null;

  @UpdateDateColumn()
  updatedAt: Date;
}
