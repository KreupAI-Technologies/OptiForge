import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export type EmailLogStatus = 'sent' | 'failed' | 'skipped';
export type EmailLogServer = 'company' | 'platform';

/** One outgoing email: what was sent, through which server, and the result. */
@Entity('it_email_log')
@Index('IDX_it_email_log_company_created', ['companyId', 'createdAt'])
export class EmailLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Null for platform mail sent outside any company (e.g. system alerts). */
  @Column({ type: 'varchar', nullable: true })
  companyId: string | null;

  @Column({ type: 'varchar', length: 1000 })
  toAddress: string;

  @Column({ type: 'varchar', length: 500 })
  subject: string;

  /** notification | digest | transactional | test */
  @Column({ type: 'varchar', length: 30, default: 'transactional' })
  kind: string;

  @Column({ type: 'varchar', length: 10 })
  status: EmailLogStatus;

  @Column({ type: 'varchar', length: 10 })
  server: EmailLogServer;

  @Column({ type: 'varchar', length: 255, nullable: true })
  messageId: string | null;

  @Column({ type: 'text', nullable: true })
  error: string | null;

  @Column({ type: 'int', default: 0 })
  attachmentCount: number;

  @CreateDateColumn()
  createdAt: Date;
}
