import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** One recorded server error (kept 14 days; bursts are counted, not all stored). */
@Entity('it_error_occurrences')
@Index('IDX_it_error_occurrences_group_at', ['groupId', 'at'])
export class ErrorOccurrence {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  groupId: string;

  @Column({ type: 'timestamptz' })
  at: Date;

  @Column({ type: 'varchar', length: 10, nullable: true })
  method: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  path: string | null;

  @Column({ type: 'int', nullable: true })
  status: number | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  correlationId: string | null;

  @Column({ type: 'varchar', nullable: true })
  companyId: string | null;

  @Column({ type: 'varchar', nullable: true })
  userId: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  instanceId: string | null;
}
