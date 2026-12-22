import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique,
} from 'typeorm';

export enum TaxType {
  GST = 'GST',
  CGST = 'CGST',
  SGST = 'SGST',
  IGST = 'IGST',
  CESS = 'CESS',
  TDS = 'TDS',
  TCS = 'TCS',
  VAT = 'VAT',
  SERVICE_TAX = 'Service Tax',
  CUSTOMS_DUTY = 'Customs Duty',
}

export enum TaxCategory {
  INPUT_TAX = 'Input Tax',
  OUTPUT_TAX = 'Output Tax',
  WITHHOLDING_TAX = 'Withholding Tax',
  COLLECTED_TAX = 'Collected Tax',
}

@Unique('UQ_tax_masters_company_taxCode', ['companyId', 'taxCode'])
@Entity('tax_masters')
export class TaxMaster {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 50 })
  taxCode: string;

  @Column({ length: 255 })
  taxName: string;

  @Column({
    type: 'varchar',
    length: 50,
    enum: TaxType,
  })
  taxType: TaxType;

  @Column({
    type: 'varchar',
    length: 50,
    enum: TaxCategory,
  })
  taxCategory: TaxCategory;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  taxRate: number;

  /** Section of the act a withholding rate comes from, e.g. 194C. */
  @Column({ type: 'varchar', length: 20, nullable: true })
  sectionCode: string | null;

  /** Yearly amount below which no tax is withheld. */
  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  thresholdAmount: number | null;

  @Column({ type: 'date' })
  effectiveFrom: Date;

  @Column({ type: 'date', nullable: true })
  effectiveTo: Date;

  @Column({ type: 'text', nullable: true })
  description: string;

  // GL Account mapping
  @Column({ type: 'varchar', nullable: true })
  taxPayableAccountId: string;

  @Column({ type: 'varchar', nullable: true })
  taxReceivableAccountId: string;

  @Column({ type: 'varchar', nullable: true })
  taxExpenseAccountId: string;

  @Column({ default: true })
  isActive: boolean;

  @Column({ nullable: true, length: 100 })
  createdBy: string;

  @Column({ nullable: true, length: 100 })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
