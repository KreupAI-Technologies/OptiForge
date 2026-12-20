import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Raw security signals (failed sign-ins, permission refusals...) kept for a
 * few days so counted alert rules can look at a time window across all
 * backend replicas.
 */
@Entity('it_security_signals')
@Index('IDX_it_security_signals_window', ['companyId', 'kind', 'createdAt'])
export class SecuritySignalRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  companyId: string;

  @Column({ type: 'varchar', length: 40 })
  kind: string;

  @Column({ type: 'varchar', nullable: true })
  userId: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  ip: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
