import type { NumberingSchemes } from '../services/cpq-numbering';
import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

// General CPQ Settings
@Entity('cpq_settings')
export class CPQSettings {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  companyId: string;

  // Quotes: number prefix, default validity of new quotes
  @Column({ default: 'QT' })
  quoteNumberPrefix: string;

  @Column({ type: 'int', default: 30 })
  defaultQuoteValidityDays: number;

  /** No longer read: new quotes use the company's base currency. */
  @Column({ default: 'INR' })
  defaultCurrency: string;

  // Approval before a quote is sent (QuoteService.needsApproval)
  @Column({ default: false })
  requireQuoteApproval: boolean;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  autoApprovalThreshold: number;

  /** No quote or quote line may carry a larger discount (percent). */
  @Column({ type: 'decimal', precision: 5, scale: 2, default: 50 })
  maxDiscountPercentage: number;

  @Column({ default: false })
  requireDiscountApproval: boolean;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  discountApprovalThreshold: number;

  // Proposals and contracts
  @Column({ default: 'PR' })
  proposalNumberPrefix: string;

  @Column({ default: false })
  requireProposalApproval: boolean;

  @Column({ default: 'CT' })
  contractNumberPrefix: string;

  @Column({ type: 'int', default: 12 })
  defaultContractTermMonths: number;

  @Column({ default: true })
  requireContractApproval: boolean;

  // Numbering schemes (prefix, separator, year/month, counter width) per document
  @Column({ type: 'json', nullable: true })
  numberingSchemes: NumberingSchemes | null;

  @Column({ type: 'varchar', nullable: true })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

// Integrations
@Entity('cpq_integrations')
export class CPQIntegration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  companyId: string;

  @Column()
  name: string;

  @Column({
    type: 'enum',
    enum: ['crm', 'erp', 'cad', 'ecommerce', 'esignature', 'custom'],
  })
  integrationType: 'crm' | 'erp' | 'cad' | 'ecommerce' | 'esignature' | 'custom';

  @Column({ type: 'varchar', nullable: true })
  provider: string;

  @Column({ default: false })
  isActive: boolean;

  @Column({ type: 'json', nullable: true })
  configuration: {
    apiUrl?: string;
    apiKey?: string;
    clientId?: string;
    clientSecret?: string;
    webhookUrl?: string;
    syncSettings?: Record<string, boolean>;
  };

  @Column({ type: 'json', nullable: true })
  fieldMappings: {
    sourceField: string;
    targetField: string;
    transformationType?: string;
  }[];

  @Column({ type: 'timestamp', nullable: true })
  lastSyncAt: Date;

  @Column({
    type: 'enum',
    enum: ['success', 'failed', 'in_progress', 'never'],
    default: 'never',
  })
  lastSyncStatus: 'success' | 'failed' | 'in_progress' | 'never';

  @Column({ type: 'text', nullable: true })
  lastSyncError: string | null;

  @Column({ type: 'varchar', nullable: true })
  createdBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
