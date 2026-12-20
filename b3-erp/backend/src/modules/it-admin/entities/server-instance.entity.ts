import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * One running backend process (platform-wide, not per company). Each
 * instance reports itself every telemetry interval (ServerTelemetryService);
 * one that stops reporting shows as offline.
 */
@Entity('it_server_instances')
export class ServerInstance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index('UQ_it_server_instances_instance', { unique: true })
  @Column({ type: 'varchar', length: 200 })
  instanceId: string;

  @Column({ type: 'varchar', length: 200 })
  hostname: string;

  @Column({ type: 'int' })
  pid: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  appVersion: string | null;

  @Column({ type: 'varchar', length: 30 })
  nodeVersion: string;

  @Column({ type: 'int' })
  cpuCount: number;

  @Column({ type: 'timestamptz' })
  startedAt: Date;

  @Column({ type: 'timestamptz' })
  lastSeenAt: Date;

  /** The latest sample, for the instance list. */
  @Column({ type: 'jsonb', nullable: true })
  latest: Record<string, number | null> | null;
}
