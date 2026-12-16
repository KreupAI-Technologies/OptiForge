import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Per-company configuration of procurement automation, edited on the
 * Procurement Automation page (Configuration tab). One row per company.
 */
@Entity('procurement_automation_settings')
@Unique('UQ_procurement_automation_settings_company', ['companyId'])
export class ProcurementAutomationSettings {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100 })
  companyId: string;

  /** Minimum confidence (50-100 %) before a suggestion is shown. */
  @Column({ type: 'int', default: 85 })
  confidenceThreshold: number;

  // continuous | scheduled | manual
  @Column({ type: 'varchar', length: 20, default: 'continuous' })
  learningMode: string;

  @Column({ default: true })
  anomalyDetection: boolean;

  @Column({ default: true })
  autoApproveUnderThreshold: boolean;

  /** Order value below which automatic approval applies. */
  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  autoApproveThreshold: number;

  @Column({ default: true })
  supplierMatching: boolean;

  @Column({ default: false })
  predictiveOrdering: boolean;

  @Column({ default: true })
  contractRenewals: boolean;

  @Column({ type: 'varchar', length: 255, nullable: true })
  updatedBy: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
