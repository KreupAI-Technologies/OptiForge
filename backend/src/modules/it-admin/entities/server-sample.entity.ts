import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** One telemetry interval of one backend instance (kept 7 days). */
@Entity('it_server_samples')
@Index('IDX_it_server_samples_at', ['at'])
export class ServerSample {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 200 })
  instanceId: string;

  @Column({ type: 'timestamptz' })
  at: Date;

  @Column({ type: 'int' })
  intervalSeconds: number;

  /** Process CPU over the interval, % of all cores. */
  @Column({ type: 'float', nullable: true })
  cpuPct: number | null;

  /** Host memory in use, %. */
  @Column({ type: 'float', nullable: true })
  memPct: number | null;

  @Column({ type: 'float', nullable: true })
  diskPct: number | null;

  @Column({ type: 'float', nullable: true })
  load1: number | null;

  @Column({ type: 'float', nullable: true })
  rssMb: number | null;

  @Column({ type: 'float', nullable: true })
  heapUsedMb: number | null;

  /** Event loop delay p99 over the interval. */
  @Column({ type: 'float', nullable: true })
  eventLoopLagMs: number | null;

  @Column({ type: 'float', nullable: true })
  dbLatencyMs: number | null;

  @Column({ type: 'int', default: 0 })
  requests: number;

  @Column({ type: 'int', default: 0 })
  errors5xx: number;

  @Column({ type: 'float', nullable: true })
  avgMs: number | null;

  @Column({ type: 'float', nullable: true })
  p95Ms: number | null;
}
