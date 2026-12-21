import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Generic JSON document storage for services that used to keep their records in
 * process memory (lost on every restart and not shared between instances).
 * One row per record; `collection` names the kind of record.
 *
 * companyId makes the tenant filter and subscriber scope these rows like any
 * other table.
 */
@Entity('app_documents')
@Index('UQ_app_documents_collection_doc', ['collection', 'docId'], { unique: true })
export class AppDocument {
  @PrimaryGeneratedColumn('uuid')
  pk: string;

  @Column({ type: 'varchar', length: 100 })
  collection: string;

  @Column({ type: 'varchar', length: 100 })
  docId: string;

  @Index('IDX_app_documents_companyId')
  @Column({ type: 'varchar', nullable: true })
  companyId: string | null;

  @Column({ type: 'jsonb' })
  data: Record<string, unknown>;

  /** Bumped on every write; a save from a stale read is refused. */
  @Column({ type: 'int', default: 1 })
  version: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

/** Per-collection running numbers (SR-000001, ...), safe under concurrency. */
@Entity('app_document_counters')
export class AppDocumentCounter {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @Column({ type: 'varchar', length: 100, primary: true })
  name: string;

  @Column({ type: 'bigint', default: 0 })
  value: string;
}
