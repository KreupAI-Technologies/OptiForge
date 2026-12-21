import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

export type SmtpSecurity = 'starttls' | 'ssl' | 'none';

/**
 * A company's outgoing mail settings. Without a row, or with `useOwnServer`
 * off, mail goes through the platform server from the SMTP_* environment.
 * The SMTP password is sealed (AES-256-GCM) and never returned by the API.
 */
@Entity('it_email_settings')
@Unique('UQ_it_email_settings_company', ['companyId'])
export class EmailSettings {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  companyId: string;

  /** Off = this company's emails are not sent at all (logged as skipped). */
  @Column({ default: true })
  sendingEnabled: boolean;

  @Column({ default: false })
  useOwnServer: boolean;

  @Column({ type: 'varchar', length: 255, nullable: true })
  host: string | null;

  @Column({ type: 'int', default: 587 })
  port: number;

  @Column({ type: 'varchar', length: 10, default: 'starttls' })
  security: SmtpSecurity;

  @Column({ type: 'varchar', length: 255, nullable: true })
  username: string | null;

  @Column({ type: 'text', nullable: true })
  passwordSealed: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  fromName: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  fromEmail: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  replyTo: string | null;

  @Column({ type: 'varchar', nullable: true })
  updatedBy: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
