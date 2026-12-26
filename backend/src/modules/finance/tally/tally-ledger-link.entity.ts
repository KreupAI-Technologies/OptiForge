import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

/** The account, customer or supplier that stands for a Tally ledger. */
@Unique('UQ_finance_tally_ledger_links_company_name', ['companyId', 'nameKey'])
@Entity('finance_tally_ledger_links')
export class TallyLedgerLink {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index('IDX_finance_tally_ledger_links_company')
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Tally treats ledger names as the same whatever their case and spacing. */
  @Column({ type: 'varchar', length: 255 })
  nameKey: string;

  @Column({ type: 'varchar', length: 255 })
  tallyName: string;

  @Column({ type: 'varchar', length: 20 })
  kind: 'account' | 'Customer' | 'Vendor';

  @Column({ type: 'varchar', length: 36 })
  targetId: string;

  /** The opening balance is in the books, so a second file doesn't enter it again. */
  @Column({ type: 'boolean', default: false })
  openingEntered: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
