import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/**
 * Last number handed out per company and series (a series is the table,
 * column and prefix, e.g. `quality_ncrs.ncrNumber:NCR-2026-`). Written only
 * by nextDocumentNumber, with raw SQL. `companyId` is '' for rows that
 * belong to no company.
 */
@Entity('document_sequences')
export class DocumentSequence {
  @PrimaryColumn({ type: 'varchar', length: 64, default: '' })
  companyId: string;

  @PrimaryColumn({ type: 'varchar', length: 255 })
  series: string;

  @Column({ type: 'bigint' })
  lastValue: string;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
