import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

export interface OptionListValue {
  /** What a record stores. */
  value: string;
  /** What the user reads. */
  label: string;
  /** false = no longer offered; records that already hold it keep it. */
  isActive: boolean;
}

/** Masters that already hold the values of a list. */
export const OPTION_LIST_SOURCES = [
  'departments',
  'units',
  'payment_terms',
  'leave_types',
] as const;
export type OptionListSource = (typeof OPTION_LIST_SOURCES)[number];

/** The choices of one dropdown (payment method, lead source, ...), kept per company. */
@Unique('UQ_option_lists_company_key', ['companyId', 'key'])
@Entity('option_lists')
export class OptionList {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  /** What the screens ask for, such as `shipping_method`. */
  @Column({ type: 'varchar', length: 100 })
  key: string;

  @Column({ type: 'varchar', length: 150 })
  name: string;

  @Column({ type: 'varchar', length: 50 })
  module: string;

  /** Program logic knows these codes: they can be renamed, ordered and hidden, not added or removed. */
  @Column({ type: 'boolean', default: false })
  locked: boolean;

  /** Set when the values are the rows of a master; `values` is then empty. */
  @Column({ type: 'varchar', length: 30, nullable: true })
  source: OptionListSource | null;

  /** The value a new form starts on; null = the first one. */
  @Column({ type: 'varchar', length: 255, nullable: true })
  defaultValue: string | null;

  /** In the order they are offered. */
  @Column({ type: 'jsonb', default: () => `'[]'` })
  values: OptionListValue[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
